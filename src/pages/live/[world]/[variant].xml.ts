import type { APIRoute } from 'astro';
import { paths, makeLiveModel } from '../../../lib/live-models.mjs';
export function getStaticPaths() {
  return paths;
}
export const GET: APIRoute = ({ params, props }) =>
  new Response(makeLiveModel(props.id, params.world, props.alt), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
