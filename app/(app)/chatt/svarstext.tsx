import { Fragment } from "react";

/**
 * Renderar svaret med hänvisningarna [1] som klickbara märken.
 *
 * Modellen skriver hänvisningarna i löptexten; här blir de länkar ner till
 * motsvarande källkort. Att kunna hoppa från ett påstående till källan är
 * skillnaden mellan ett svar man kan använda i talarstolen och ett man
 * bara får hoppas på.
 */
export function Svarstext({ text }: { text: string }) {
  const delar = text.split(/(\[\d+\])/g);

  return (
    <p className="whitespace-pre-wrap text-bp-svart">
      {delar.map((del, i) => {
        const traff = del.match(/^\[(\d+)\]$/);

        if (!traff) return <Fragment key={i}>{del}</Fragment>;

        const nummer = traff[1];
        return (
          <a
            key={i}
            href={`#kalla-${nummer}`}
            className="mx-0.5 inline-flex size-[1.15em] translate-y-[-0.15em] items-center justify-center rounded-full bg-bp-dis align-middle text-[0.7em] font-medium text-bp-plommon transition hover:bg-bp-mauve-ljus"
            aria-label={`Källa ${nummer}`}
          >
            {nummer}
          </a>
        );
      })}
    </p>
  );
}
