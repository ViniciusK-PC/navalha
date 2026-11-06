import type { MetadataRoute } from "next";

// Permite "Adicionar à tela inicial" no celular (painel da equipe e portal do cliente).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Navalha — gestão para barbearias",
    short_name: "Navalha",
    description: "Agenda, comanda, caixa, comissões e clube de assinatura para barbearias.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#18181b",
    theme_color: "#18181b",
    lang: "pt-BR",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      { name: "Agenda", url: "/app/agenda" },
      { name: "Comandas", url: "/app/comandas" },
      { name: "Minha área (cliente)", url: "/cliente" },
    ],
  };
}
