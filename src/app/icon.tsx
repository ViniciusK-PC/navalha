import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** Ícone do Navalha (tesoura dourada sobre fundo escuro). */
export function NavalhaIcon({ px }: { px: number }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#18181b", borderRadius: px * 0.22 }}>
      <svg width={px * 0.56} height={px * 0.56} viewBox="0 0 24 24" fill="none" stroke="#d4a64a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="6" r="3" />
        <path d="M8.12 8.12 12 12" />
        <path d="M20 4 8.12 15.88" />
        <circle cx="6" cy="18" r="3" />
        <path d="M14.8 14.8 20 20" />
      </svg>
    </div>
  );
}

export default function Icon() {
  return new ImageResponse(<NavalhaIcon px={512} />, size);
}
