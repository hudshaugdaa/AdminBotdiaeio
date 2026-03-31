import {
  type ButtonInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
  type TextChannel,
} from "discord.js";
import { COLORS, ROLE_IDS, isMediador, isSuporte } from "../config.js";
import { db, schema, eq, and } from "../lib/db.js";
import { generatePixCopiaECola, parseAmount } from "../lib/pix.js";
import { updateQueueEmbed, fetchGuild } from "../lib/utils.js";

export async function handleButton(interaction: ButtonInteraction) {
  const [action, ...parts] = interaction.customId.split(":");

  try {
    switch (action) {
      case "mediator_join":
        await handleMediatorJoin(interaction, parts[0]);
        break;
      case "queue_enter":
        await handleQueueEnter(interaction, parseInt(parts[0]));
        break;
      case "queue_leave":
        await handleQueueLeave(interaction, parseInt(parts[0]));
        break;
      case "queue_leave_confirm":
        await handleQueueLeaveConfirm(interaction, parseInt(parts[0]));
        break;
      case "payment_confirm":
        await handlePaymentConfirm(interaction, parseInt(parts[0]));
        break;
      case "payment_cancel":
        await interaction.reply({
          content: "❌ Pagamento cancelado. Para entrar na fila, clique em **Entrar na Fila** e pague novamente.",
          flags: 64,
        });
        break;
      case "dashboard_config":
        await handleDashboardConfig(interaction);
        break;
      case "dashboard_queues":
        await handleDashboardQueues(interaction);
        break;
      case "support_open":
        await handleSupportOpen(interaction);
        break;
      case "ticket_close":
        await handleTicketClose(interaction, parts[0]);
        break;
      default:
        await interaction.reply({
          content: "❌ Ação desconhecida.",
          flags: 64,
        });
    }
  } catch (err) {
    console.error("[ButtonHandler] Error:", err);
    const msg = { content: "❌ Ocorreu um erro ao processar sua ação.", flags: 64 };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(msg);
    } else {
      await interaction.reply(msg);
    }
  }
}

async function handleMediatorJoin(interaction: ButtonInteraction, channelId: string) {
  if (!interaction.guildId) return;

  if (!isMediador(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Mediadores** podem se registrar nas filas.",
      flags: 64,
    });
    return;
  }

  let channelName: string = channelId;
  let queueChannel: TextChannel | null = null;
  try {
    const ch = await interaction.client.channels.fetch(channelId);
    if (ch && "name" in ch && ch.name) {
      channelName = ch.name;
      queueChannel = ch as TextChannel;
    }
  } catch {
  }

  await db
    .insert(schema.mediatorAssignments)
    .values({
      guildId: interaction.guildId,
      channelId: channelId,
      mediatorId: interaction.user.id,
    })
    .onConflictDoUpdate({
      target: [schema.mediatorAssignments.guildId, schema.mediatorAssignments.channelId],
      set: { mediatorId: interaction.user.id },
    });

  if (queueChannel) {
    try {
      await queueChannel.permissionOverwrites.edit(interaction.user.id, {
        ViewChannel: true,
        SendMessages: true,
      });
    } catch (err) {
      console.error("[handleMediatorJoin] Erro ao conceder permissão no canal:", err);
    }
  }

  await interaction.reply({
    embeds: [
      new EmbedBuilder()
        .setColor(COLORS.GREEN)
        .setTitle("✅ Mediador Registrado!")
        .setDescription(
          `Você está agora gerenciando a fila **${channelName}** e tem acesso ao canal <#${channelId}>.\n\n` +
            "• Configure sua chave PIX e e-mail no **/dashboard** para ativar a verificação automática.\n" +
            `• Caso a fila atinja **50 jogadores** e a partida não inicie automaticamente, use o comando \`/partida\` e selecione o canal <#${channelId}> para criá-la manualmente.`,
        ),
    ],
    flags: 64,
  });
}

async function handleQueueEnter(interaction: ButtonInteraction, queueId: number) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const queue = await db.query.queues.findFirst({
    where: eq(schema.queues.id, queueId),
  });

  if (!queue || !queue.isActive) {
    await interaction.editReply({ content: "❌ Esta fila não está mais ativa." });
    return;
  }

  const playerCount = await db.query.queuePlayers.findMany({
    where: eq(schema.queuePlayers.queueId, queueId),
  });

  if (playerCount.length >= (queue.maxPlayers ?? 40)) {
    await interaction.editReply({ content: "❌ A fila está cheia!" });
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

  const assignment = await db.query.mediatorAssignments.findFirst({
    where: and(
      eq(schema.mediatorAssignments.guildId, interaction.guildId),
      eq(schema.mediatorAssignments.channelId, queue.channelId),
    ),
  });

  if (!assignment) {
    await interaction.editReply({
      content: "❌ Esta fila ainda não tem um mediador registrado. Aguarde um mediador se registrar no **/painel**.",
    });
    return;
  }

  const mediatorConfig = await db.query.mediatorConfigs.findFirst({
    where: and(
      eq(schema.mediatorConfigs.guildId, interaction.guildId),
      eq(schema.mediatorConfigs.userId, assignment.mediatorId),
    ),
  });

  if (!mediatorConfig?.pixKey) {
    await interaction.editReply({
      content: "❌ O mediador desta fila ainda não configurou a chave PIX. Aguarde a configuração.",
    });
    return;
  }

  const amount = parseAmount(queue.value);
  const pixCode = generatePixCopiaECola(mediatorConfig.pixKey, amount);

  const embed = new EmbedBuilder()
    .setColor(COLORS.YELLOW)
    .setTitle(`💰 Pagamento — Fila das ${queue.hour}h`)
    .setDescription(
      `**Valor:** ${queue.value}\n**Chave PIX:** \`${mediatorConfig.pixKey}\`\n\n` +
        "📋 **PIX Copia e Cola:**\n```\n" + pixCode + "\n```\n\n" +
        "Copie o código acima e cole no app do seu banco para pagar.\n" +
        "Após o pagamento, clique em **Já Paguei**.",
    )
    .setFooter({ text: "⚠️ Ao sair da fila, você perde a vaga e o pagamento não é devolvido." });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`payment_confirm:${queueId}`)
      .setLabel("✅ Já Paguei")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`payment_cancel:${queueId}`)
      .setLabel("❌ Cancelar")
      .setStyle(ButtonStyle.Danger),
  );

  await interaction.editReply({ embeds: [embed], components: [row] });
}

async function handleQueueLeave(interaction: ButtonInteraction, queueId: number) {
  if (!interaction.guildId) return;

  const player = await db.query.queuePlayers.findFirst({
    where: and(
      eq(schema.queuePlayers.queueId, queueId),
      eq(schema.queuePlayers.userId, interaction.user.id),
    ),
  });

  if (!player) {
    await interaction.reply({
      content: "❌ Você não está nesta fila.",
      flags: 64,
    });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.RED)
    .setTitle("⚠️ Confirmar Saída da Fila")
    .setDescription(
      "Ao sair da fila:\n" +
        "• Você **perde sua vaga** imediatamente\n" +
        "• O **dinheiro pago não é devolvido**\n" +
        "• Para voltar, precisará **pagar novamente**\n\n" +
        "Tem certeza que deseja sair?",
    );

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_leave_confirm:${queueId}`)
      .setLabel("Sair da Fila")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`payment_cancel:${queueId}`)
      .setLabel("Cancelar")
      .setStyle(ButtonStyle.Secondary),
  );

  await interaction.reply({ embeds: [embed], components: [row], flags: 64 });
}

async function handleQueueLeaveConfirm(interaction: ButtonInteraction, queueId: number) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  await db
    .delete(schema.queuePlayers)
    .where(
      and(
        eq(schema.queuePlayers.queueId, queueId),
        eq(schema.queuePlayers.userId, interaction.user.id),
      ),
    );

  await updateQueueEmbed(interaction.client, queueId);

  await interaction.editReply({
    content: "✅ Você saiu da fila. **Lembre-se:** o dinheiro pago não é devolvido. Para voltar, você precisará pagar novamente.",
  });
}

async function handlePaymentConfirm(interaction: ButtonInteraction, queueId: number) {
  const modal = new ModalBuilder()
    .setCustomId(`modal_player_name:${queueId}`)
    .setTitle("Confirmação de Pagamento");

  const nameInput = new TextInputBuilder()
    .setCustomId("player_name")
    .setLabel("Seu Nome Completo (igual ao PIX enviado)")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Ex: João Silva")
    .setRequired(true)
    .setMaxLength(50);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(nameInput),
  );

  await interaction.showModal(modal);
}

async function handleDashboardConfig(interaction: ButtonInteraction) {
  if (!interaction.guildId) return;

  if (!isMediador(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Mediadores** podem configurar o dashboard.",
      flags: 64,
    });
    return;
  }

  const existingConfig = await db.query.mediatorConfigs.findFirst({
    where: and(
      eq(schema.mediatorConfigs.guildId, interaction.guildId),
      eq(schema.mediatorConfigs.userId, interaction.user.id),
    ),
  });

  const modal = new ModalBuilder()
    .setCustomId("modal_mediator_config")
    .setTitle("Configurações do Mediador");

  const pixInput = new TextInputBuilder()
    .setCustomId("pix_key")
    .setLabel("Chave PIX (CPF, e-mail ou aleatória)")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Ex: seuemail@gmail.com")
    .setRequired(true)
    .setMaxLength(100)
    .setValue(existingConfig?.pixKey ?? "");

  const emailInput = new TextInputBuilder()
    .setCustomId("email")
    .setLabel("Gmail para verificar pagamentos PIX")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Ex: seuemail@gmail.com")
    .setRequired(false)
    .setMaxLength(100)
    .setValue(existingConfig?.email ?? "");

  const passwordInput = new TextInputBuilder()
    .setCustomId("email_password")
    .setLabel("Senha de app do Gmail (não a senha normal)")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Gere em: Conta Google > Segurança > Senhas de app")
    .setRequired(false)
    .setMaxLength(100);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(pixInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(emailInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(passwordInput),
  );

  await interaction.showModal(modal);
}

async function handleDashboardQueues(interaction: ButtonInteraction) {
  if (!interaction.guildId) return;

  if (!isMediador(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Mediadores** podem ver as filas.",
      flags: 64,
    });
    return;
  }

  await interaction.deferReply({ flags: 64 });

  const activeQueues = await db.query.queues.findMany({
    where: and(
      eq(schema.queues.guildId, interaction.guildId),
      eq(schema.queues.isActive, true),
    ),
  });

  if (activeQueues.length === 0) {
    await interaction.editReply({ content: "📋 Não há filas ativas no momento." });
    return;
  }

  const queueLines = await Promise.all(
    activeQueues.map(async (q) => {
      const players = await db.query.queuePlayers.findMany({
        where: eq(schema.queuePlayers.queueId, q.id),
      });
      let chName = q.channelId;
      try {
        const ch = await interaction.client.channels.fetch(q.channelId);
        if (ch && "name" in ch && ch.name) chName = ch.name;
      } catch {
      }
      return `• **${chName}** (${q.hour}h) — ${players.length}/${q.maxPlayers ?? 40} jogadores — Valor: ${q.value}`;
    }),
  );

  const embed = new EmbedBuilder()
    .setColor(COLORS.BLUE)
    .setTitle("📋 Filas Ativas")
    .setDescription(queueLines.join("\n"))
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleSupportOpen(interaction: ButtonInteraction) {
  if (!interaction.guildId) return;

  await interaction.deferReply({ flags: 64 });

  const existingTicket = await db.query.supportTickets.findFirst({
    where: and(
      eq(schema.supportTickets.guildId, interaction.guildId),
      eq(schema.supportTickets.userId, interaction.user.id),
    ),
  });

  if (existingTicket && !existingTicket.closedAt) {
    try {
      const ch = await interaction.client.channels.fetch(existingTicket.channelId);
      if (ch) {
        await interaction.editReply({
          content: `⚠️ Você já tem um ticket aberto: <#${existingTicket.channelId}>`,
        });
        return;
      }
    } catch {
    }
  }

  const guild = await fetchGuild(interaction.client, interaction.guildId);
  if (!guild) {
    await interaction.editReply({ content: "❌ Não foi possível acessar o servidor." });
    return;
  }

  const ticketChannel = (await guild.channels.create({
    name: `ticket-${interaction.user.username}`,
    type: ChannelType.GuildText,
    permissionOverwrites: [
      {
        id: interaction.guildId,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: interaction.user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      {
        id: ROLE_IDS.SUPORTE,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      {
        id: ROLE_IDS.MEDIADOR,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      {
        id: ROLE_IDS.OWNER,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
    ],
  })) as TextChannel;

  await db.insert(schema.supportTickets).values({
    guildId: interaction.guildId,
    userId: interaction.user.id,
    channelId: ticketChannel.id,
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.ORANGE)
    .setTitle("🎫 Ticket de Suporte")
    .setDescription(
      `Olá <@${interaction.user.id}>! Descreva seu problema e nossa equipe responderá em breve.\n\n` +
        "Quando o assunto for resolvido, clique em **Fechar Ticket**.",
    )
    .setTimestamp();

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`ticket_close:${ticketChannel.id}`)
      .setLabel("🔒 Fechar Ticket")
      .setStyle(ButtonStyle.Danger),
  );

  await ticketChannel.send({ content: `<@${interaction.user.id}>`, embeds: [embed], components: [row] });

  await interaction.editReply({
    content: `✅ Ticket criado! Acesse: ${ticketChannel}`,
  });
}

async function handleTicketClose(interaction: ButtonInteraction, channelId: string) {
  if (!interaction.guildId) return;

  const ticket = await db.query.supportTickets.findFirst({
    where: eq(schema.supportTickets.channelId, channelId),
  });

  if (!ticket) {
    await interaction.reply({ content: "❌ Ticket não encontrado.", flags: 64 });
    return;
  }

  const isStaff = isSuporte(interaction.member);
  const isTicketOwner = ticket.userId === interaction.user.id;

  if (!isStaff && !isTicketOwner) {
    await interaction.reply({
      content: "❌ Apenas o dono do ticket ou a equipe de suporte pode fechá-lo.",
      flags: 64,
    });
    return;
  }

  await interaction.reply({
    content: "🔒 Ticket será fechado em **5 segundos**...",
  });

  await db
    .update(schema.supportTickets)
    .set({ closedAt: new Date() })
    .where(eq(schema.supportTickets.channelId, channelId));

  setTimeout(async () => {
    try {
      const channel = await interaction.client.channels.fetch(channelId) as TextChannel | null;
      if (channel) {
        await channel.delete("Ticket fechado").catch(() => null);
      }
    } catch {
    }
  }, 5000);
}
