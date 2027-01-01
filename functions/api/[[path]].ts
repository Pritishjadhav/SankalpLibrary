interface PagesEnv {
  API: {
    fetch(request: Request): Promise<Response>;
  };
}

function shouldRetryServiceBinding(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const pathname = new URL(request.url).pathname;
  return pathname.startsWith('/api/auth/');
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
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const canRetry = shouldRetryServiceBinding(context.request);
  const retryRequest = canRetry ? context.request.clone() : null;

  try {
    return await context.env.API.fetch(context.request);
  } catch (err) {
    console.error('[Pages API Proxy] Service binding fetch error:', err);
    if (retryRequest) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        return await context.env.API.fetch(retryRequest);
      } catch (retryErr) {
        console.error(
          '[Pages API Proxy] Service binding retry failed:',
          retryErr,
        );
      }
    }
    return new Response(
      JSON.stringify({
        success: false,
        code: 'AUTH_SERVICE_UNREACHABLE',
        message: 'Unable to reach authentication service. Please try again.',
      }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      },
    );
  }
};
