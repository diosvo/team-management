import { Highlight, type HighlightProps, Span } from '@chakra-ui/react';
import { deburr } from 'es-toolkit';

interface HighlightTextProps extends Omit<HighlightProps, 'children'> {
  children: string | Array<string>;
}

const fold = (text: string) => deburr(text).toLowerCase();

/**
 * The part of the text the query matches, accents aside.
 * @example matchedPart('Bình Thạnh', 'binh'); // 'Bình'
 */
function matchedPart(text: string, query: string): string {
  const folded = fold(text);
  const term = fold(query.trim());
  const start = folded.indexOf(term);

  // Letters like `ß` fold into two, which shifts the positions
  if (start < 0 || folded.length !== text.length) return query;
  return text.slice(start, start + term.length);
}

/** Marks the query in the text, ignoring case and accents. */
export default function HighlightText({
  query,
  children,
  ...props
}: HighlightTextProps) {
  // One code unit per accented letter, as `matchedPart` expects
  const text = [children].flat().join(', ').normalize('NFC');

  return (
    // One element, as a flex parent (e.g. a link) spaces out loose pieces
    <Span>
      <Highlight
        ignoreCase
        query={
          Array.isArray(query)
            ? query.map((part) => matchedPart(text, part))
            : matchedPart(text, query)
        }
        styles={{ backgroundColor: 'yellow' }}
        {...props}
      >
        {text}
      </Highlight>
    </Span>
  );
}
