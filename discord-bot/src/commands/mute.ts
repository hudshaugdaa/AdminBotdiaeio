import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  ChannelType,
  type TextChannel,
} from "discord.js";
import { isMediador } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("mute")
  .setDescription("Muta um canal — ninguém consegue escrever [Mediador]")
  .setDMPermission(false)
  .addChannelOption((opt) =>
    opt
      .setName("canal")
      .setDescription("Canal para mutar")
      .setRequired(true)
      .addChannelTypes(ChannelType.GuildText),
  );

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: "❌ Este comando só pode ser usado em servidores.", flags: 64 });
    return;
  }

  if (!isMediador(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Mediadores** ou superior podem usar este comando.",
      flags: 64,
    });
    return;
  }

  const channel = interaction.options.getChannel("canal", true) as TextChannel;

  await channel.permissionOverwrites.edit(interaction.guildId!, {
    SendMessages: false,
  });

  await interaction.reply({
    content: `🔇 Canal ${channel} mutado. Ninguém consegue enviar mensagens.`,
    flags: 64,
  });
}
