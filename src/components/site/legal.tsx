import { PageHeading } from "./sections";

export function Legal({ title, intro, sections }: { title: string; intro: string; sections: [heading: string, ...paragraphs: string[]][] }) {
  return (
    <div className="shell pb-20">
      <PageHeading title={title}>{intro}</PageHeading>
      <div className="max-w-prose space-y-10">
        {sections.map(([heading, ...paragraphs]) => (
          <section key={heading}>
            <h2 className="text-xl font-extrabold">{heading}</h2>
            {paragraphs.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-ink-3">{p}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
