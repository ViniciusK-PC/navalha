import type { Metadata } from "next";
import { LegalPage } from "@/web/components/layout/legal-page";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de uso"
      updatedAt="27/10/2026"
      sections={[
        {
          heading: "1. Sobre o Navalha",
          paragraphs: [
            "O Navalha é um sistema online de gestão para barbearias: agenda, página de agendamento, comandas, caixa, comissões, clube de assinatura, fidelidade e relatórios.",
            "Ao criar uma conta, você declara ter pelo menos 18 anos e poderes para representar a barbearia cadastrada.",
          ],
        },
        {
          heading: "2. Conta e acesso",
          paragraphs: [
            "Você é responsável por manter sua senha em segredo e por todas as ações feitas com sua conta e pelas pessoas da equipe que você convidar.",
            "Avise-nos imediatamente se suspeitar de uso indevido da sua conta.",
          ],
        },
        {
          heading: "3. Teste grátis e assinatura",
          paragraphs: [
            "Novas contas têm 14 dias de teste grátis, sem cartão de crédito. Após o teste, o uso continua mediante a assinatura de um dos planos disponíveis.",
            "Você pode cancelar a assinatura a qualquer momento; o acesso continua até o fim do período já pago.",
          ],
        },
        {
          heading: "4. Uso adequado",
          paragraphs: [
            "Não é permitido usar o Navalha para enviar mensagens não solicitadas em massa, armazenar conteúdo ilegal ou tentar acessar dados de outras barbearias.",
            "As mensagens de WhatsApp são abertas e enviadas pelo próprio usuário; respeite o consentimento dos seus clientes.",
          ],
        },
        {
          heading: "5. Dados dos seus clientes",
          paragraphs: [
            "Os dados de clientes cadastrados pela barbearia pertencem à barbearia, que atua como controladora nos termos da LGPD. O Navalha atua como operador e trata esses dados apenas para prestar o serviço.",
            "Você pode exportar ou excluir os dados da sua barbearia a qualquer momento.",
          ],
        },
        {
          heading: "6. Disponibilidade e responsabilidade",
          paragraphs: [
            "Trabalhamos para manter o sistema disponível e seguro, mas podem ocorrer interrupções para manutenção ou por fatores fora do nosso controle.",
            "O Navalha não se responsabiliza por valores combinados diretamente entre a barbearia e seus clientes.",
          ],
        },
        {
          heading: "7. Contato",
          paragraphs: ["Dúvidas sobre estes termos podem ser enviadas pelos canais de atendimento informados no site."],
        },
      ]}
    />
  );
}
