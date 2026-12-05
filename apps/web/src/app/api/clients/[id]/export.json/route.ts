import { NextResponse } from 'next/server';
import { requireCoach } from '@/lib/apiRoute';

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/clients/{id}/export.json — everything Vela holds about one of her athletes, as
 * one JSON file: the same document the athlete gets from Export my data in the app. For a
 * coach answering an athlete's request for a copy of her data.
 *
 * The coach herself only, signed in to the portal: an assistant's API key is refused, so a
 * full copy of someone's health data is never one tool call away. The database checks the
 * athlete is hers and writes each download to the audit log (export_client_data).
 */
export async function GET(req: Request, { params }: Ctx) {
  const { supabase, via, refused } = await requireCoach(req);
  if (refused) return refused;
  if (via === 'assistant')
    return NextResponse.json(
      {
        error: "An athlete's full data is downloaded from her page in the portal, not with a key.",
      },
      { status: 403 },
    );
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id))
    return NextResponse.json({ error: 'No such client.' }, { status: 404 });

  const { data, error } = await supabase.rpc('export_client_data', { p_client_id: id });
  if (error) {
    // 42501: not hers, or no such athlete. Either way, nothing to say about the id.
    if (error.code === '42501')
      return NextResponse.json({ error: 'No such client.' }, { status: 404 });
    console.error('[vela] export_client_data', error.code, error.message);
    return NextResponse.json({ error: 'Could not make the export. Try again.' }, { status: 500 });
  }

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="vela-data-${id.slice(0, 8)}-${day}.json"`,
      'cache-control': 'no-store',
    },
  });
}
