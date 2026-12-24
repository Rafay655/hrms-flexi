export function ReportLoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  const message = status === 403 ? "Check your Insight 360 permissions and selected company."
    : status === 401 ? "Your session expired. Sign in again."
    : status === 404 ? "This reporting endpoint is unavailable. Check the API address and deployment version."
    : status && status >= 500 ? "The reporting service encountered an error. Retry or contact your administrator."
    : "The reporting service could not be reached. Check your connection and try again.";

  return (
    <div role="alert" className="m-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-gray-900">
      <p>{message} {status && <span>(HTTP {status})</span>}</p>
      <button type="button" onClick={retry} className="mt-3 rounded-lg bg-brand-900 px-4 py-2 font-semibold text-white">Retry</button>
    </div>
  );
}
