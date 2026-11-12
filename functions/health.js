export async function onRequest({ env }) {
  try {
    await env.DB.prepare('SELECT 1').first();
    return Response.json({ ok: true, database: 'd1' });
  } catch (cause) {
    console.error('Health check failed:', cause);
    return Response.json({ ok: false }, { status: 503 });
  }
}
