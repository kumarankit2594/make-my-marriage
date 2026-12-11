const paths = {
  heart: "M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z",
  left: "m12 5-7 7 7 7M5 12h14",
  right: "m12 5 7 7-7 7M5 12h14",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "m3 3 18 18M9.9 6.2A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a15 15 0 0 1-3.2 3.5M6.1 7.1A15 15 0 0 0 2 12s3.5 6 10 6a10.7 10.7 0 0 0 4-.8",
  shield: "M12 22s7-3.5 7-10V5l-7-3-7 3v7c0 6.5 7 10 7 10Zm-3-10 2 2 4-4",
  envelopeCheck: "M12 19H3V5h18v7M3 6l9 7 9-7m-6 11 2 2 5-5",
  guests: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  ceremony: "M2 9 12 3l10 6H2Zm2 12h16M6 9v12m6-12v12m6-12v12",
  task: "m8 12 3 3 7-7m3 4a9 9 0 1 1-5-8",
  wallet: "M20 9V5H4v14h16v-4m-6-6h7v6h-7zm3 3h.01",
};

export function LoginIcon({ name, className = "size-4" }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
