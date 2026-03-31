import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
} from "discord.js";
import { COLORS, isOwner } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("dashboard")
  .setDescription("Posta o painel de controle dos mediadores [Owner]")
  .setDMPermission(false);

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: "❌ Este comando só pode ser usado em servidores.", flags: 64 });
    return;
  }

  if (!isOwner(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas o **Owner** pode usar este comando.",
      flags: 64,
    });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.GREEN)
    .setTitle("⚙️ Dashboard dos Mediadores — Diario da França")
    .setDescription(
      "Use os botões abaixo para configurar suas informações de pagamento ou visualizar as filas ativas.\n\n" +
        "**⚙️ Configurar:** Define sua chave PIX, e-mail Gmail e senha de app do Google para verificação automática de pagamentos.\n" +
        "> • **Chave PIX** — usada para gerar o código Copia e Cola dos jogadores\n" +
        "> • **E-mail Gmail** — conta que recebe a notificação do PIX\n" +
        "> • **Senha de app do Google** — gerada em *Conta Google → Segurança → Senhas de app* (não é a senha normal)\n\n" +
        "**📋 Ver Filas:** Mostra um resumo de todas as filas ativas no servidor.\n\n" +
        "⚠️ A verificação automática só funciona quando o **e-mail** e a **senha de app** estiverem configurados.",
    )
    .setTimestamp()
    .setFooter({ text: "Apenas mediadores têm acesso a este painel" });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("dashboard_config")
      .setLabel("⚙️ Configurar")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("dashboard_queues")
      .setLabel("📋 Ver Filas")
      .setStyle(ButtonStyle.Secondary),
  );

  await interaction.reply({ embeds: [embed], components: [row] });
}
