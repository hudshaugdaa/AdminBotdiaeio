import {
  SlashCommandBuilder,
  EmbedBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { COLORS } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("help")
  .setDescription("Lista todos os comandos disponíveis")
  .setDMPermission(false);

export async function execute(interaction: ChatInputCommandInteraction) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.BLUE)
    .setTitle("📋 Comandos — Diario da França Bot")
    .addFields(
      {
        name: "👑 Owner",
        value: [
          "`/painel` — Posta o painel dos mediadores com botões de fila",
          "`/fila` — Cria a mensagem de fila dos usuários com botões Entrar/Sair",
          "`/dashboard` — Posta o painel de controle dos mediadores",
          "`/suporte` — Posta o painel de suporte com botão de ticket",
        ].join("\n"),
      },
      {
        name: "🎯 Mediador",
        value: [
          "`/mute [canal]` — Muta o canal, ninguém consegue escrever",
          "`/desmute [canal]` — Libera o chat do canal",
          "`/sala` — Envia o ID e senha da sala no canal",
          "`/partida [canal]` — Cria canal de partida manualmente",
        ].join("\n"),
      },
      {
        name: "🛡️ Suporte / Mediador",
        value: ["`/remover [usuário] [canal]` — Remove um jogador da fila"].join(
          "\n",
        ),
      },
      {
        name: "👥 Todos os Membros",
        value: ["`/help` — Lista os comandos disponíveis"].join("\n"),
      },
    )
    .setTimestamp()
    .setFooter({ text: "Diario da França • Bot de Filas" });

  await interaction.reply({ embeds: [embed], flags: 64 });
}
