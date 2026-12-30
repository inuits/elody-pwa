// XMLHttpRequest because fetch cannot report how much of the body was sent
export const postWithProgress = (
  url: string,
  body: FormData,
  signal: AbortSignal,
  onProgress: (sentFraction: number) => void,
): Promise<Response> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = ({ loaded, total }) =>
      onProgress(total ? loaded / total : 0);
    request.upload.onload = () => onProgress(1);
    request.onload = () =>
      resolve(
        new Response(request.responseText || null, { status: request.status }),
      );
    request.onerror = () => reject(new TypeError("Network error"));
    request.onabort = () => reject(signal.reason);
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(body);
  });
