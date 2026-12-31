interface PagesEnv {
  API: {
    fetch(request: Request): Promise<Response>;
  };
}

/**
 * Proxies all `/api/*` requests from Cloudflare Pages to the `sankalp-abhyasika`
 * Worker over the internal `API` Service Binding, preserving headers, cookies,
 * streaming request bodies, and binary responses.
 */
export const onRequest = async (context: {
  request: Request;
  env: PagesEnv;
}): Promise<Response> => {
  if (!context.env?.API) {
    return new Response(
      JSON.stringify({
        success: false,
        message: 'API service binding is not configured.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  try {
    return await context.env.API.fetch(context.request);
  } catch (err) {
    console.error('[Pages API Proxy] Service binding fetch error:', err);
    return new Response(
      JSON.stringify({
        success: false,
        message: 'Unable to reach authentication service. Please try again.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }
};
