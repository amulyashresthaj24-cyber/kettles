/** Question list. Native disclosure, so it works before any script loads. */
export function Questions({
  title,
  items,
}: {
  title: string;
  items: readonly (readonly [question: string, answer: string])[];
}) {
  return (
    <section id="faq" className="pb-[var(--section)]">
      <div className="k-wrap k-split">
        <h2 className="k-h2">{title}</h2>
        <div className="k-faq">
          {items.map(([question, answer], i) => (
            <details key={question} open={i === 0}>
              <summary>{question}</summary>
              <p className="k-text">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
