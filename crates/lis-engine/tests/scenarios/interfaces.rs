//! Instrument configuration through the engine (REQ-INT-005, REQ-INT-009,
//! REQ-OPS-001): a change restarts the listeners so it takes effect at once.

use std::net::{IpAddr, Ipv4Addr};
use std::time::Duration;

use lis_core::{CommandError, ErrorCode, InstrumentId, UserId};
use lis_engine::{Engine, RegisterInstrument, SetInstrumentEnabled, UpdateInstrumentConnection};
use lis_interfaces::{ConnectionSettings, ListenerDetailCode, ListenerState};
use lis_store::testing::local_port;

use crate::fixture::{TestEngine, code_of};

fn tcp(port: u16, allowed_peers: Vec<IpAddr>) -> ConnectionSettings {
    ConnectionSettings::AstmTcp {
        bind_address: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port,
        allowed_peers,
    }
}

fn registration(port: u16) -> RegisterInstrument {
    RegisterInstrument {
        code: "SYN-ANALYZER".to_owned(),
        name: "Synthetic analyzer".to_owned(),
        connection: tcp(port, vec![IpAddr::V4(Ipv4Addr::LOCALHOST)]),
        enabled: true,
    }
}

/// Calls the interfaces command `name` with plausible input; `None` for other areas.
pub(crate) async fn interfaces_call(
    engine: &Engine,
    name: &str,
    _target: UserId,
) -> Option<Result<(), CommandError>> {
    let instrument_id = InstrumentId::generate();
    Some(match name {
        "list_instruments" => engine.list_instruments().await.map(drop),
        "register_instrument" => engine.register_instrument(registration(1)).await.map(drop),
        "update_instrument_connection" => engine
            .update_instrument_connection(UpdateInstrumentConnection {
                instrument_id,
                expected_revision: 1,
                connection: tcp(1, vec![IpAddr::V4(Ipv4Addr::LOCALHOST)]),
            })
            .await
            .map(drop),
        "set_instrument_enabled" => engine
            .set_instrument_enabled(SetInstrumentEnabled {
                instrument_id,
                expected_revision: 1,
                enabled: false,
            })
            .await
            .map(drop),
        _ => return None,
    })
}

/// The listener state of the only instrument, waiting up to two seconds for `wanted`.
async fn wait_for_state(
    t: &TestEngine,
    wanted: ListenerState,
) -> (ListenerState, Option<ListenerDetailCode>) {
    for _ in 0..200 {
        let status = t.engine.list_listener_status().await.unwrap();
        if status[0].state == wanted {
            return (status[0].state, status[0].detail);
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the listener did not reach {wanted:?}");
}

#[tokio::test]
async fn configuration_changes_restart_the_listeners() {
    let t = TestEngine::start().await;
    t.admin_session().await;
    let registered = t
        .engine
        .register_instrument(registration(local_port()))
        .await
        .unwrap();
    assert!(registered.listeners_restarted);
    assert!(
        registered.message.contains("restarted"),
        "{}",
        registered.message
    );
    wait_for_state(&t, ListenerState::Listening).await;

    let moved = t
        .engine
        .update_instrument_connection(UpdateInstrumentConnection {
            instrument_id: registered.instrument.id,
            expected_revision: registered.instrument.revision,
            connection: tcp(local_port(), vec![IpAddr::V4(Ipv4Addr::LOCALHOST)]),
        })
        .await
        .unwrap();
    assert!(moved.listeners_restarted);
    wait_for_state(&t, ListenerState::Listening).await;

    let disabled = t
        .engine
        .set_instrument_enabled(SetInstrumentEnabled {
            instrument_id: registered.instrument.id,
            expected_revision: moved.instrument.revision,
            enabled: false,
        })
        .await
        .unwrap();
    assert!(!disabled.instrument.enabled);
    let state = wait_for_state(&t, ListenerState::Disabled).await;
    assert_eq!(state.1, Some(ListenerDetailCode::ConfigurationDisabled));

    let listed = t.engine.list_instruments().await.unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].revision, 3);
    let security: Vec<String> = t.events("security").into_iter().map(|e| e.0).collect();
    for action in [
        "interface.register_instrument",
        "interface.update_connection",
        "interface.set_enabled",
    ] {
        assert!(security.iter().any(|a| a == action), "{action}");
    }
    t.engine.shutdown().await;
}

/// Who disabled an analyzer and when is kept, with the account's name, until it is enabled
/// again (ticket #5051).
#[tokio::test]
async fn a_disabled_instrument_keeps_who_disabled_it_until_it_is_enabled() {
    let t = TestEngine::start().await;
    t.admin_session().await;
    let registered = t
        .engine
        .register_instrument(registration(local_port()))
        .await
        .unwrap();
    assert!(registered.instrument.disabled.is_none());
    let set = |expected_revision, enabled| SetInstrumentEnabled {
        instrument_id: registered.instrument.id,
        expected_revision,
        enabled,
    };
    let disabled = t
        .engine
        .set_instrument_enabled(set(registered.instrument.revision, false))
        .await
        .unwrap();
    let kept = t.engine.list_instruments().await.unwrap();
    let stamp = kept[0].disabled.as_ref().expect("disabled stamp");
    assert!(!stamp.by.is_empty());
    assert!(stamp.by_display.is_some());
    // The command's answer has the account's ID and time; the name is looked up on reads.
    let answered = disabled
        .instrument
        .disabled
        .as_ref()
        .expect("answered stamp");
    assert_eq!((&answered.by, answered.at), (&stamp.by, stamp.at));
    // Disabling it again keeps the record of the first time.
    let again = t
        .engine
        .set_instrument_enabled(set(disabled.instrument.revision, false))
        .await
        .unwrap();
    assert_eq!(again.instrument.disabled, disabled.instrument.disabled);
    let enabled = t
        .engine
        .set_instrument_enabled(set(again.instrument.revision, true))
        .await
        .unwrap();
    assert!(enabled.instrument.disabled.is_none());
    assert!(
        t.engine.list_instruments().await.unwrap()[0]
            .disabled
            .is_none()
    );
    t.engine.shutdown().await;
}

#[tokio::test]
async fn a_tcp_instrument_needs_a_lab_network_allow_list() {
    let t = TestEngine::start().await;
    t.admin_session().await;
    let mut input = registration(local_port());
    input.connection = tcp(local_port(), vec![]);
    let error = t.engine.register_instrument(input).await.unwrap_err();
    assert_eq!(error.code(), ErrorCode::Validation);
    let json = serde_json::to_value(&error).unwrap();
    assert_eq!(json["fieldErrors"][0]["field"], "connection.allowedPeers");
    let mut public = registration(local_port());
    public.connection = tcp(local_port(), vec![IpAddr::V4(Ipv4Addr::new(8, 8, 8, 8))]);
    assert_eq!(
        code_of(t.engine.register_instrument(public).await),
        ErrorCode::Validation
    );
    assert!(t.engine.list_instruments().await.unwrap().is_empty());
}
