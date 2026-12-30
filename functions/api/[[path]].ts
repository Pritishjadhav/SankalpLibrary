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
  return context.env.API.fetch(context.request);
};
