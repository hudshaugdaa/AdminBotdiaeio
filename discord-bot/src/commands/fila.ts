import {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { isOwner } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("fila")
  .setDescription("Cria a mensagem de fila com botões Entrar/Sair [Owner]")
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

  const chName =
    interaction.channel && "name" in interaction.channel
      ? (interaction.channel.name as string)
      : null;

  const hourMatch = chName?.match(/^(\d{1,2})-/);
  const detectedHour = hourMatch ? parseInt(hourMatch[1]) : null;

  const modal = new ModalBuilder()
    .setCustomId(`modal_queue_create:${interaction.channelId}:${detectedHour ?? "ask"}`)
    .setTitle("Criar Fila de Partida");

  const valueInput = new TextInputBuilder()
    .setCustomId("value")
    .setLabel("Valor de Entrada (ex: R$ 5,00)")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("R$ 5,00")
    .setRequired(true)
    .setMaxLength(20);

  if (detectedHour !== null) {
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(valueInput),
    );
  } else {
    const hourInput = new TextInputBuilder()
      .setCustomId("hour")
      .setLabel("Horário da Fila (ex: 13, 15, 19)")
      .setStyle(TextInputStyle.Short)
      .setPlaceholder("13")
      .setRequired(true)
      .setMaxLength(2);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(hourInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(valueInput),
    );
  }

  await interaction.showModal(modal);
}
