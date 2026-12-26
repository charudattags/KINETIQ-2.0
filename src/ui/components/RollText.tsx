/**
 * Text-roll for primary buttons: the label slides up on hover/focus.
 * The visible line is the single DOM text node; the duplicate line is a
 * CSS pseudo-element so the accessible name is not repeated.
 */
export function RollText({ text }: { text: string }) {
  return (
    <span className="roll">
      <span className="roll-track" data-text={text}>
        {text}
      </span>
    </span>
  );
}
