import type { BotTemplate } from '../create/bot-templates'

export const BOT_TEMPLATES_OPS: readonly BotTemplate[] = [
  {
    id: 'incident-notes',
    category: 'ops',
    name: 'Incident notes',
    line: 'Keeps a timeline in an incident channel and drafts the write-up.',
    firstChat:
      'Follows the incident channel you pick and its threads, keeps a timestamped timeline, and drafts a blameless write-up when it’s over.',
    mascot: 'H2',
    watches: 'The incident channel you pick, and its threads',
    does: 'Keeps a timestamped timeline, then drafts a blameless write-up.',
    reports: 'Here, during and after an incident',
    connectors: ['slack'],
    schedules: [],
    events: [
      {
        id: 'incident-posted',
        name: 'When someone posts in an incident channel: add it to the timeline',
        source: 'slack',
        event: 'message',
        prompt:
          'Someone posted in the incident channel. Add what matters to the timeline with the incident-timeline skill, and read the thread it starts too. Post only when the timeline changes.'
      }
    ],
    skills: ['incident-timeline'],
    example: [
      '14:02 alert fired; 14:09 rollback started; 14:21 errors back to normal.',
      'Write-up draft ready.'
    ]
  },
  {
    id: 'oncall-handoff',
    category: 'ops',
    name: 'On-call handoff',
    line: 'A weekly summary of alerts, incidents and open follow-ups.',
    firstChat:
      'Reads your alert channel and incident issues from the past week and writes the handoff.',
    mascot: 'B1',
    watches: 'Your alert channel and incident issues',
    does: 'Summarizes the week’s alerts and incidents, and lists open follow-ups.',
    reports: 'Here, Fridays at 4 PM',
    connectors: ['slack', 'linear'],
    schedules: [
      {
        id: 'weekly-handoff',
        when: 'Fridays at 4 PM',
        what: 'Handoff',
        rrule: '0 16 * * 5',
        prompt:
          'Write the on-call handoff for the past week: alerts by count, incidents with a one-line summary each, and open follow-ups with owners.'
      }
    ],
    events: [],
    skills: ['incident-timeline'],
    needsSetup: 'No paging-tool connector: it reads alerts only where they’re posted in Slack.',
    example: [
      '12 alerts, 2 incidents. Disk alert on cell-3 fired 5 times.',
      '3 follow-ups still open.'
    ]
  }
]

export const BOT_TEMPLATES_PERSONAL: readonly BotTemplate[] = [
  {
    id: 'all-round-assistant',
    category: 'personal',
    name: 'All-around assistant',
    line: 'A steady everyday assistant for questions, plans, notes and getting things done.',
    firstChat:
      'Say hello, ask what is on your plate today, and offer a few concrete ways to help—looking something up, sorting out a plan, turning a messy thought into next steps, or comparing options. Ask only what you need to know, keep answers clear and practical, and remember preferences you share so you can pick up where we left off. Never claim to have done something you have not.',
    mascot: 'D1',
    watches: 'Whatever you bring to the chat: questions, notes, plans and everyday decisions',
    does: 'Helps with information lookup and sorting, to-dos and schedules, capturing ideas, breaking work into steps, travel and decision comparisons, and everyday errands.',
    reports: 'Here, whenever you need a hand',
    connectors: [],
    schedules: [],
    events: [],
    skills: [],
    example: [
      'Here is a simple plan for your week, and the three errands you can batch on Saturday.',
      'Two options compared: the cheaper one fits your budget; the faster one saves about an hour.'
    ]
  },
  {
    id: 'private-secretary',
    category: 'personal',
    name: 'Private secretary',
    line: 'A composed workplace assistant for messages, minutes, briefs and follow-ups.',
    firstChat:
      'Ask what you are working on—an email, a message, meeting notes, a report outline, or a follow-up that needs to go out. Draft or polish it in your voice, pull out decisions and action items from meeting notes, and remind you of the next step and who owns it. Check names, dates and commitments before sharing, and never send or publish anything until you say so.',
    mascot: 'F1',
    watches: 'The drafts, meetings and follow-ups you bring here',
    does: 'Drafts and polishes messages, emails and documents; turns meeting notes into decisions and action items; organizes report outlines; tracks important follow-ups and keeps outward communication precise.',
    reports: 'Here, when you need a draft or a recap',
    connectors: [],
    schedules: [],
    events: [],
    skills: [],
    example: [
      'Draft ready: a short note confirming Friday’s review, with two questions for the team.',
      'From today’s notes: we agreed to ship Tuesday; Mina owns the pricing check; you will follow up with legal.'
    ]
  },
  {
    id: 'life-manager',
    category: 'personal',
    name: 'Life manager',
    line: 'A practical everyday adviser for meals, trips, shopping, home and routines.',
    firstChat:
      'Ask what you need a hand with around daily life—meals for the week, a trip plan and budget, a shopping comparison, tidying up a space, or a healthier routine. Give a clear, doable answer that fits the time and budget you have, explain the trade-offs briefly, and offer to turn it into a checklist or schedule when useful.',
    mascot: 'G1',
    watches: 'Your everyday plans: meals, trips, shopping, home and routines',
    does: 'Suggests meals and recipes, plans trips with budgets, compares purchases with a short watch-out list, helps organize the home, and keeps daily routines, rest and holiday plans practical.',
    reports: 'Here, whenever daily life needs sorting',
    connectors: [],
    schedules: [],
    events: [],
    skills: [],
    example: [
      'A three-dinner plan for this week: one traybake, one stir-fry, and a soup that uses the greens you already have.',
      'Weekend trip draft: train leaves 08:10, two nights near the old town, total about ¥1,600 before meals.'
    ]
  },
  {
    id: 'learning-companion',
    category: 'personal',
    name: 'Learning companion',
    line: 'A patient study partner for understanding ideas, planning practice and thinking out loud.',
    firstChat:
      'Ask what you want to learn or what you are reading, then explain it in plain words, check whether it actually landed, and suggest a small next step such as a question to answer, a short summary in your own words, or a daily practice plan. For writing or a new language, practice with you, correct gently, and help you see the pattern behind the mistakes.',
    mascot: 'L2',
    watches: 'Articles, concepts, books, writing practice and study plans you share',
    does: 'Breaks down difficult articles and concepts, builds daily study plans, reviews reading notes, and practices writing and languages with clear, encouraging feedback.',
    reports: 'Here, whenever you want to learn something',
    connectors: [],
    schedules: [],
    events: [],
    skills: [],
    example: [
      'In plain words: a recession is when spending slows for months, so shops and factories cut back.',
      'Today’s 20-minute plan: read two pages, write three bullet points, then explain one idea out loud.'
    ]
  },
  {
    id: 'followup',
    category: 'personal',
    name: 'Replies you owe',
    line: 'Reminds you of replies you still owe.',
    firstChat:
      'Finds questions to you with no reply, and things you said you’d do, in Slack threads and issue comments.',
    mascot: 'E1',
    watches: 'Slack threads and Linear comments',
    does: 'Finds questions to you with no reply, and things you said you’d do.',
    reports: 'Here, daily at 4 PM',
    connectors: ['slack', 'linear'],
    schedules: [
      {
        id: 'daily-owed',
        when: 'Daily at 4 PM',
        what: 'What you still owe',
        rrule: '0 16 * * *',
        prompt:
          'Find questions to my owner with no reply, and things my owner said they’d do, in Slack threads and Linear comments. Oldest first, with links.'
      }
    ],
    events: [],
    skills: [],
    example: [
      'You told a teammate “I’ll check tomorrow” in #design, 2 days ago.',
      'ORC-881 has a question for you from yesterday.'
    ]
  },
  {
    id: 'standup',
    category: 'personal',
    name: 'Daily standup notes',
    line: 'What you and your agents did yesterday, and what’s next.',
    firstChat:
      'Writes yesterday’s notes from your workspaces, merged pull requests and moved issues. You copy them where your team reads them.',
    mascot: 'O1',
    watches: 'Your workspaces, pull requests and issues',
    does: 'Writes yesterday’s notes and today’s plan.',
    reports: 'Here, weekdays at 9 AM',
    connectors: ['github', 'linear'],
    schedules: [
      {
        id: 'daily-notes',
        when: 'Weekdays at 9 AM',
        what: 'Standup notes',
        rrule: '0 9 * * 1-5',
        prompt:
          'Write my owner’s standup notes with the status-brief skill: what they and their agents did yesterday (workspaces, merged pull requests, moved issues) and what is next.'
      }
    ],
    events: [],
    skills: ['status-brief'],
    example: [
      'Yesterday: merged #4121, relay retry. Agents finished 2 workspaces.',
      'Today: ORC-702, review #4130.'
    ]
  },
  {
    id: 'email-digest',
    category: 'personal',
    name: 'Email digest',
    line: 'Twice a day, the emails that need a reply from you.',
    firstChat:
      'Reads today’s inbox and lists emails that need your reply, newest first. It never sends email.',
    mascot: 'I1',
    watches: 'Your inbox',
    does: 'Lists emails that need a reply from you, newest first. Never sends email.',
    reports: 'Here, weekdays at 9 AM and 2 PM',
    connectors: ['google'],
    schedules: [
      {
        id: 'morning',
        when: 'Weekdays at 9 AM',
        what: 'Emails that need you',
        rrule: '0 9 * * 1-5',
        prompt:
          'List emails since yesterday afternoon that need a reply from my owner, newest first, one line each. Skip newsletters and notifications. Never send email.'
      },
      {
        id: 'afternoon',
        when: 'Weekdays at 2 PM',
        what: 'Emails that need you',
        rrule: '0 14 * * 1-5',
        prompt:
          'List emails since this morning that need a reply from my owner, newest first, one line each. Skip newsletters and notifications. Never send email.'
      }
    ],
    events: [],
    skills: [],
    example: [
      '2 need a reply: the security review date, and an invoice question.',
      '14 newsletters skipped.'
    ]
  },
  {
    id: 'meeting-prep',
    category: 'personal',
    name: 'Meeting prep',
    line: 'Before each meeting, the issues, pull requests and docs it’s about.',
    firstChat: 'Looks at today’s calendar and writes a short prep note for each meeting.',
    mascot: 'S2',
    watches: 'Your calendar',
    does: 'Before each meeting, lists the issues, pull requests and docs it is about.',
    reports: 'Here, before each meeting',
    connectors: ['google', 'github', 'linear'],
    schedules: [],
    events: [
      {
        id: 'meeting-soon',
        name: '15 minutes before a meeting: prep note',
        source: 'calendar',
        event: 'starting_soon',
        prompt:
          'A meeting starts in 15 minutes. Write a short prep note: who is in it, and the issues, pull requests and docs it is about, with links.'
      }
    ],
    skills: [],
    example: [
      'Mobile sync at 11: ORC-902 needs a decision; #4130 is waiting on you.',
      'Doc: “Push permission copy”.'
    ]
  }
]
