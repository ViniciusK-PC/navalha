import { NextResponse, type NextRequest } from "next/server";
import { apiServer } from "@/web/api/server";

// Link do e-mail de confirmação: a API confirma o e-mail e faz o login; aqui só levamos a pessoa para a tela certa.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await apiServer.auth.confirmEmail(token);

  if (!result.ok) {
    return NextResponse.redirect(new URL("/entrar?erro=link-invalido", request.url));
  }
  return NextResponse.redirect(new URL(result.data.redirectTo, request.url));
}
