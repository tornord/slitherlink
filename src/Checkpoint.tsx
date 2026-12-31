export default function Checkpoint({ color = "black", size = 120, ...props }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="Checkpoint"
      {...props}
    >
      {/* Pin */}
      <path d="M60 98C54 92 24 68 24 44a36 36 0 0 1 72 0C96 68 66 92 60 98Z" />
      {/* Inner ring, open where the check passes through */}
      <path d="M83 37A24 24 0 1 1 71.3 22.8" />
      {/* Check */}
      <path d="M48 44l9 9 23-26" />
      {/* Ground ring, open behind the pin tip */}
      <path d="M44 95c-11 2-17 5-17 9 0 5 15 9 33 9s33-4 33-9c0-4-6-7-17-9" />
    </svg>
  );
}
