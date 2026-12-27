import type { APIRoute } from 'astro';
import traces from '../../data/curves.json';
import lessons from '../../data/live.json';

export function getStaticPaths() {
  return Object.keys(traces).map((id) => ({ params: { id } }));
}

// Use the same rounded values and resolution as the interactive plot.
// A UTF-8 BOM keeps Chinese parameter names readable in desktop spreadsheets.
export const GET: APIRoute = ({ params }) => {
  const id = params.id as keyof typeof traces;
  const { label, unit, curves, start, ms, digits } = traces[id];
  const headers = lessons[id].names.map((name, i) => {
    const title =
      (i ? 'B' : 'A') + ' · ' + name + ' · ' + label + ' (' + unit + ')';
    return '"' + title.replaceAll('"', '""') + '"';
  });
  const rows = curves[0].map((_, i) => {
    const stamp = ((start + ms * i) / 1000).toFixed(ms % 1 ? 4 : 3);
    return [
      stamp,
      ...curves.map((line) => (line[i] / 10 ** digits).toFixed(digits)),
    ].join(',');
  });
  return new Response(
    '\uFEFFtime_s,' + headers.join(',') + '\r\n' + rows.join('\r\n') + '\r\n',
    { headers: { 'Content-Type': 'text/csv; charset=utf-8' } },
  );
};
