import styles from "./Avatar.module.css";

/** The first letters of the first and last word of a name, in capitals ("Robert D." gives "RD"). */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => (word ? (Array.from(word)[0] ?? "") : ""))
    .join("");
  return letters.toLocaleUpperCase();
}

/** A round mark with a person's initials; decorative, the name is always written beside it. */
export function Avatar({ name, size = "small" }: { name: string; size?: "small" | "large" }) {
  return (
    <span aria-hidden="true" className={styles.avatar} data-size={size}>
      {initialsOf(name)}
    </span>
  );
}
