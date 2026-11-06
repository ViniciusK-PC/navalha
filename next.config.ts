import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O servidor e as telas ficam no mesmo projeto: as chamadas /api/v1/* são tratadas por src/api
  // (veja src/app/api/v1). Para publicar a API separada, defina API_URL no site.
  poweredByHeader: false,
};

export default nextConfig;
