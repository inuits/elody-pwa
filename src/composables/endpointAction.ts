export const callEntityEndpoint = async (
  endpointUrl: string,
  method: string | undefined | null,
  entityId: string,
  body?: Record<string, unknown>,
): Promise<Response> => {
  const response = await fetch(`/${endpointUrl.replace("$id", entityId)}`, {
    method: method?.toUpperCase() || "GET",
    headers: { "Content-Type": "application/json" },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`Response status: ${response.status}`);
  return response;
};
