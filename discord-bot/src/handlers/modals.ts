import {
  type ModalSubmitInteraction,
  EmbedBuilder,
  ChannelType,
  type TextChannel,
} from "discord.js";
import { COLORS, MAX_QUEUE_PLAYERS, SOLO_CATEGORY_ID } from "../config.js";
import { db, schema, eq, and } from "../lib/db.js";
import {
  buildQueueEmbed,
  buildQueueButtons,
  updateQueueEmbed,
  createMatchChannel,
  getGuildChannels,
} from "../lib/utils.js";
import { checkPixPayment } from "../lib/email.js";

export async function handleModal(interaction: ModalSubmitInteraction) {
  const [action, ...parts] = interaction.customId.split(":");

  try {
    switch (action) {
      case "modal_queue_create":
        await handleQueueCreate(interaction);
        break;
      case "modal_player_name":
        await handlePlayerName(interaction, parseInt(parts[0]));
        break;
      case "modal_mediator_config":
        await handleMediatorConfig(interaction);
        break;
      case "modal_room_info":
        await handleRoomInfo(interaction, parts[0]);
        break;
      default:
        await interaction.reply({
          content: "❌ Formulário desconhecido.",
          flags: 64,
        });
    }
  } catch (err) {
    console.error("[ModalHandler] Error:", err);
    const msg = { content: "❌ Ocorreu um erro ao processar o formulário.", flags: 64 };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(msg);
    } else {
      await interaction.reply(msg);
    }
  }
}

async function handleQueueCreate(interaction: ModalSubmitInteraction) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const parts = interaction.customId.split(":");
  const preDetectedChannelId = parts[1] ?? null;
  const preDetectedHourStr = parts[2] ?? "ask";

  let hour: number;
  const value = interaction.fields.getTextInputValue("value").trim();

  if (preDetectedHourStr !== "ask") {
    hour = parseInt(preDetectedHourStr);
  } else {
    const hourRaw = interaction.fields.getTextInputValue("hour").trim();
    hour = parseInt(hourRaw);
  }

  if (isNaN(hour) || hour < 0 || hour > 23) {
    await interaction.editReply({ content: "❌ Horário inválido. Use um número entre 0 e 23." });
    return;
  }

  let targetChannel: TextChannel;

  if (preDetectedHourStr !== "ask" && preDetectedChannelId) {
    try {
      targetChannel = (await interaction.client.channels.fetch(preDetectedChannelId)) as TextChannel;
    } catch {
      await interaction.editReply({ content: "❌ Não foi possível acessar o canal da fila." });
      return;
    }
  } else {
    const allChannels = await getGuildChannels(interaction.client, interaction.guildId);

    const targetChannelData = allChannels.find(
      (c) =>
        c.type === ChannelType.GuildText &&
        "parent_id" in c &&
        c.parent_id === SOLO_CATEGORY_ID &&
        c.name?.startsWith(`${hour}-`),
    );

    if (!targetChannelData) {
      await interaction.editReply({
        content: `❌ Canal para as **${hour}h** não encontrado na categoria Diário | solo. Verifique se o canal **${hour}-00h** existe.`,
      });
      return;
    }

    try {
      targetChannel = (await interaction.client.channels.fetch(targetChannelData.id)) as TextChannel;
    } catch {
      await interaction.editReply({ content: "❌ Não foi possível acessar o canal da fila." });
      return;
    }
  }

  const existingActiveQueue = await db.query.queues.findFirst({
    where: and(
      eq(schema.queues.channelId, targetChannel.id),
      eq(schema.queues.isActive, true),
    ),
  });

  if (existingActiveQueue) {
    await interaction.editReply({
      content: `❌ Já existe uma fila ativa em ${targetChannel}. Aguarde a fila atual ser encerrada.`,
    });
    return;
  }

  const queueCountResult = await db.query.queues.findMany({
    where: eq(schema.queues.channelId, targetChannel.id),
  });
  const queueNumber = queueCountResult.length + 1;

  const [newQueue] = await db
    .insert(schema.queues)
    .values({
      guildId: interaction.guildId,
      channelId: targetChannel.id,
      hour,
      value,
      queueNumber,
      isActive: true,
    })
    .returning();

  const embed = buildQueueEmbed(hour, value, []);
  const row = buildQueueButtons(newQueue.id);

  await targetChannel.permissionOverwrites.edit(interaction.guildId, {
    SendMessages: false,
  });

  const message = await targetChannel.send({ embeds: [embed], components: [row] });

  await db
    .update(schema.queues)
    .set({ messageId: message.id })
    .where(eq(schema.queues.id, newQueue.id));

  await interaction.editReply({
    content: `✅ Fila das **${hour}h** criada em ${targetChannel}! Valor: **${value}**`,
  });
}

async function handlePlayerName(
  interaction: ModalSubmitInteraction,
  queueId: number,
) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const displayName = interaction.fields.getTextInputValue("player_name").trim();

  const queue = await db.query.queues.findFirst({
    where: eq(schema.queues.id, queueId),
  });

  if (!queue || !queue.isActive) {
    await interaction.editReply({ content: "❌ Esta fila não está mais ativa." });
    return;
  }

  const existingPlayer = await db.query.queuePlayers.findFirst({
    where: and(
      eq(schema.queuePlayers.queueId, queueId),
      eq(schema.queuePlayers.userId, interaction.user.id),
    ),
  });

  if (existingPlayer) {
    await interaction.editReply({ content: "⚠️ Você já está nesta fila!" });
    return;
  }

  const currentPlayers = await db.query.queuePlayers.findMany({
    where: eq(schema.queuePlayers.queueId, queueId),
    orderBy: (t, { asc }) => [asc(t.joinedAt)],
  });

  const maxPlayers = queue.maxPlayers ?? MAX_QUEUE_PLAYERS;

  if (currentPlayers.length >= maxPlayers) {
    await interaction.editReply({ content: "❌ A fila está cheia! Aguarde a próxima fila." });
    return;
  }

  const assignment = await db.query.mediatorAssignments.findFirst({
    where: and(
      eq(schema.mediatorAssignments.guildId, interaction.guildId),
      eq(schema.mediatorAssignments.channelId, queue.channelId),
    ),
  });

  if (assignment) {
    const mediatorConfig = await db.query.mediatorConfigs.findFirst({
      where: and(
        eq(schema.mediatorConfigs.guildId, interaction.guildId),
        eq(schema.mediatorConfigs.userId, assignment.mediatorId),
      ),
    });

    if (mediatorConfig?.email && mediatorConfig?.emailPassword) {
      try {
        const result = await checkPixPayment(
          mediatorConfig.email,
          mediatorConfig.emailPassword,
          queue.value,
          displayName,
        );

        if (!result.found) {
          await interaction.editReply({
            content:
              "❌ **Pagamento não confirmado.**\n\n" +
              "Seu pagamento ainda não foi identificado no e-mail do mediador. " +
              "Aguarde 1-2 minutos após o PIX e tente novamente.\n\n" +
              "Se já esperou e o problema continuar, entre em contato com o mediador.",
          });
          return;
        }
      } catch (err) {
        console.error("[EmailCheck] Erro ao verificar e-mail:", err);
      }
    }
  }

  await db.insert(schema.queuePlayers).values({
    queueId,
    userId: interaction.user.id,
    displayName,
  });

  const position = currentPlayers.length + 1;

  await updateQueueEmbed(interaction.client, queueId);

  await interaction.editReply({
    content:
      `✅ Você entrou na fila das **${queue.hour}h** na posição **#${position}**!\n\n` +
      `📝 Nome registrado: **${displayName}**\n` +
      `⚠️ Lembre-se: ao sair da fila, você perde a vaga e o pagamento não é devolvido.`,
  });

  if (position === maxPlayers) {
    const allPlayers = await db.query.queuePlayers.findMany({
      where: eq(schema.queuePlayers.queueId, queueId),
      orderBy: (t, { asc }) => [asc(t.joinedAt)],
    });

    await db
      .update(schema.queues)
      .set({ isActive: false })
      .where(eq(schema.queues.id, queueId));

    await updateQueueEmbed(interaction.client, queueId);
    await createMatchChannel(interaction.client, interaction.guildId, { ...queue, isActive: false }, allPlayers);
  }
}

async function handleMediatorConfig(interaction: ModalSubmitInteraction) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const pixKey = interaction.fields.getTextInputValue("pix_key").trim();
  const email = interaction.fields.getTextInputValue("email").trim();
  let emailPassword = "";
  try {
    emailPassword = interaction.fields.getTextInputValue("email_password").trim();
  } catch {
  }

  await db
    .insert(schema.mediatorConfigs)
    .values({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      pixKey,
      email: email || null,
      emailPassword: emailPassword || null,
    })
    .onConflictDoUpdate({
      target: [schema.mediatorConfigs.guildId, schema.mediatorConfigs.userId],
      set: {
        pixKey,
        email: email || null,
        emailPassword: emailPassword || null,
        updatedAt: new Date(),
      },
    });

  const embed = new EmbedBuilder()
    .setColor(COLORS.GREEN)
    .setTitle("✅ Configurações Salvas!")
    .addFields(
      { name: "Chave PIX", value: `\`${pixKey}\``, inline: true },
      { name: "E-mail", value: email || "*Não configurado*", inline: true },
      { name: "Verificação de pagamento", value: email && emailPassword ? "✅ Ativa" : "❌ Não configurada", inline: true },
    )
    .setDescription(
      "Suas configurações foram salvas. Quando um jogador clicar em **Já Paguei** e inserir o nome, " +
      "o bot verificará automaticamente o e-mail do banco para confirmar o pagamento.",
    )
    .setTimestamp()
    .setFooter({ text: "Use uma senha de app do Gmail, não sua senha normal." });

  await interaction.editReply({ embeds: [embed] });
}

async function handleRoomInfo(
  interaction: ModalSubmitInteraction,
  channelId: string,
) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const roomId = interaction.fields.getTextInputValue("room_id").trim();
  const roomPassword = interaction.fields.getTextInputValue("room_password").trim();

  let targetChannel: TextChannel;
  try {
    targetChannel = (await interaction.client.channels.fetch(channelId)) as TextChannel;
  } catch {
    await interaction.editReply({ content: "❌ Canal não encontrado." });
    return;
  }

  if (!targetChannel) {
    await interaction.editReply({ content: "❌ Canal não encontrado." });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.PURPLE)
    .setTitle("🎮 Informações da Sala")
    .addFields(
      { name: "🔢 ID da Sala", value: `\`${roomId}\``, inline: true },
      { name: "🔑 Senha", value: `\`${roomPassword}\``, inline: true },
    )
    .setTimestamp()
    .setFooter({ text: "Entre rápido! A sala aguarda os jogadores." });

  await targetChannel.send({ embeds: [embed] });

  await interaction.editReply({
    content: `✅ Informações da sala enviadas em ${targetChannel}!`,
  });
}
