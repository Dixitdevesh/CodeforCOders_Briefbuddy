import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
      <p className="mono-label">404 · Not found</p>
      <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">This page is not part of the brief.</h1>
      <p className="mt-4 text-ivory-dim">The address does not match any BriefReady page.</p>
      <div className="mt-8 flex flex-wrap gap-2">
        <Link to="/" className="btn btn-primary">Back to home</Link>
        <Link to="/workspace" className="btn btn-ghost">Open workspace</Link>
      </div>
    </div>
  );
}
