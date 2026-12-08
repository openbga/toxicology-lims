/**
 * A person as the app names them: the display name in bold, then the username in brackets
 * when it adds something. When both are the same text, the name shows once.
 */
export function PersonName({ displayName, username }: { displayName: string; username: string }) {
  return (
    <>
      <strong>{displayName}</strong>
      {displayName !== username && ` (${username})`}
    </>
  );
}
