import type { TextFormat } from "@/components/FormFields";

/**
 * A lexical decimal of 0 or more, for a limit: sent as typed, never converted to a number
 * (REQ-ANA-002). A concentration limit cannot be negative; the engine refuses it too.
 */
export const DECIMAL_FORMAT: TextFormat = {
  pattern: /^\d+(\.\d+)?$/,
  message: "Enter 0 or more, such as 0.50; a limit cannot be negative.",
  description: "Exactly as the laboratory set it, such as 0.50; 0 or more",
};

export const DISPLAY_SCALE_FORMAT: TextFormat = {
  pattern: /^\d{1,2}$/,
  message: "Enter a whole number of decimal places.",
  description: "Decimal places shown on results",
};

export const WHOLE_NUMBER_FORMAT: TextFormat = {
  pattern: /^\d+$/,
  message: "Enter a whole number.",
  description: "A whole number",
};
