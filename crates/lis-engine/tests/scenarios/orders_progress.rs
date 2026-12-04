//! The order list says how far an order has gone (#4960): an order whose specimen was tested
//! is in testing until every tested specimen has a report in effect, then it is reported.
//! Synthetic data only.

use lis_engine::{ListOrdersInput, OrderFilter, OrderProgress};

use crate::m2_lab::Role;
use crate::m3_fixture::{Bench, Staff, Variant};

async fn progress_of_sample_order(bench: &Bench) -> Option<OrderProgress> {
    bench.sign_in(Staff::Desk(Role::Accessioner)).await;
    let order_id = bench.sample().order_id;
    let listed = bench
        .lab()
        .engine()
        .list_orders(ListOrdersInput {
            filter: OrderFilter::All,
            subject_id: None,
            limit: 50,
            before_received_at: None,
            before_order_id: None,
            search: None,
        })
        .await
        .unwrap();
    listed
        .iter()
        .find(|order| order.order_id == order_id)
        .unwrap_or_else(|| panic!("the order is not listed"))
        .progress
}

#[tokio::test]
async fn a_tested_order_is_in_testing_until_its_report_is_released() {
    let bench = Bench::start(Variant::Panel).await;
    assert_eq!(
        progress_of_sample_order(&bench).await,
        Some(OrderProgress::InTesting)
    );
    bench.sign_in(Staff::Releaser).await;
    let candidate = bench.prepare(None).await.unwrap();
    assert_eq!(
        progress_of_sample_order(&bench).await,
        Some(OrderProgress::InTesting),
        "a prepared report is not a report in effect"
    );
    bench.sign_in(Staff::Releaser).await;
    bench.release(&candidate).await.unwrap();
    assert_eq!(
        progress_of_sample_order(&bench).await,
        Some(OrderProgress::Reported)
    );
}
