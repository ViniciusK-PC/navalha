import type { Metadata } from "next";
import { LegalPage } from "@/web/components/layout/legal-page";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Política de privacidade"
      updatedAt="27/10/2026"
      sections={[
        {
          heading: "1. Quem somos e qual o nosso papel",
          paragraphs: [
            "Esta política explica como o Navalha trata dados pessoais conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).",
            "Para os dados da conta (dono e equipe), o Navalha é o controlador. Para os dados dos clientes da barbearia, a barbearia é a controladora e o Navalha atua como operador.",
          ],
        },
        {
          heading: "2. Quais dados coletamos",
          paragraphs: [
            "Da conta: nome, e-mail, WhatsApp, senha (guardada de forma criptografada) e dados da barbearia.",
            "Dos clientes da barbearia: nome, WhatsApp, e-mail (opcional), data de nascimento (opcional), histórico de atendimentos, preferências de corte e fotos enviadas pela barbearia.",
            "Dados técnicos: registros de acesso, endereço IP e navegador, usados para segurança.",
          ],
        },
        {
          heading: "3. Para que usamos",
          paragraphs: [
            "Para prestar o serviço (agenda, cobranças, comissões, relatórios), enviar avisos do sistema, proteger contas contra acessos indevidos e cumprir obrigações legais.",
            "Mensagens de marketing para clientes só podem ser enviadas pela barbearia a quem deu consentimento.",
          ],
        },
        {
          heading: "4. Compartilhamento",
          paragraphs: [
            "Não vendemos dados. Compartilhamos apenas com fornecedores necessários para operar o serviço (hospedagem, envio de e-mails e, quando ativados, meios de pagamento), sempre com obrigações de confidencialidade.",
          ],
        },
        {
          heading: "5. Segurança e retenção",
          paragraphs: [
            "Os dados de cada barbearia ficam isolados das demais. Senhas são criptografadas e o acesso é controlado por perfil (administrador, recepção, barbeiro).",
            "Mantemos os dados enquanto a conta estiver ativa ou pelo prazo exigido por lei. A barbearia pode excluir ou anonimizar dados de clientes a qualquer momento.",
          ],
        },
        {
          heading: "6. Seus direitos",
          paragraphs: [
            "Você pode pedir acesso, correção, portabilidade, anonimização ou exclusão dos seus dados. Clientes de uma barbearia devem fazer esses pedidos à própria barbearia, que conta com ferramentas no sistema para atendê-los.",
          ],
        },
        {
          heading: "7. Contato do encarregado",
          paragraphs: ["Solicitações sobre privacidade podem ser enviadas pelos canais de atendimento informados no site."],
        },
      ]}
    />
  );
}
