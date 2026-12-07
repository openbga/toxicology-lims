/** Container lookup with `labelCode` looked up at once. */
export const containerLookupPath = (labelCode: string) =>
  `/containers?${new URLSearchParams({ labelCode })}`;
