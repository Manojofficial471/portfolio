/** A button's words, and what it says instead once the liquid has risen. The second line is only for the eye: a screen reader keeps to the first. */
export default function Swap({ children, then }: { children: string; then: string }) {
  return (
    <>
      <span className="first">{children}</span>
      <span className="then" aria-hidden="true" data-say={then} />
    </>
  );
}
