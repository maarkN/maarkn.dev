# maarkn-dev, the Claude Code plugin of the backoffice

Agent skills that operate the maarkn.dev backoffice through its MCP server (`/api/mcp`): applications, interviews, the week, jobs, resumes and drafts of the projects of the site. The skills only call tools of the server, which checks scopes, limits and audits every call. Nothing in this folder holds a key: the address and the key come from the environment of whoever uses it.

## Install

In Claude Code:

```
/plugin marketplace add maarkN/maarkn.dev
/plugin install maarkn-dev@maarkn-dev
```

From a clone, `/plugin marketplace add /path/to/maarkn.dev` works the same way. A fork points at its own repository and its own domain.

## Connect

The plugin has one MCP server, `maarkn`, that reads two variables when a session starts:

| Variable | Value |
|---|---|
| `MAARKN_MCP_URL` | The endpoint of the site, such as `https://maarkn.dev/api/mcp` |
| `MAARKN_MCP_KEY` | A key created in the backoffice, at `/admin/api-keys` |

Set them in the shell profile (such as `~/.zshrc`) and start a new session. Keep the key out of the `env` block of the Claude Code settings: the block of `~/.claude/settings.json` wins over the shell, so a session opened with the publishing key, as below, would still get the daily one.

`claude mcp list` shows `plugin:maarkn-dev:maarkn` connected, or "Failed to connect" and why:

- "Missing environment variables: MAARKN_MCP_URL": the address is not set.
- "HTTP 401": the server rejected the key, and the error detail says why. "Chave expirada." is a key past its validity (90 days unless another one was chosen when it was created), "Chave revogada." a revoked one, and "Credencial invalida." a key that is not set or that this server does not know. `/admin/api-keys` shows the validity of each key.
- "ECONNREFUSED" or "MCP endpoint not found": nothing answers at `MAARKN_MCP_URL`, or its path is not `/api/mcp`.

A skill that finds no connection runs `scripts/check-env.sh`, which says which variable is not set or, with both set, points to these lines. It never prints the key.

### Two keys

Publishing on the site is kept apart from everything else (ADR 0005 of the repository), so there are two keys, created from the templates of the key screen:

- **The daily key**, template **Daily** (**Dia a dia** on a screen in Portuguese): reads and writes applications and jobs, reads the profile facts, generates resumes and proposes drafts of projects. It never publishes. For `show-agenda` and `schedule-interview`, also check `calendar:read` and `calendar:write` by name: no template includes the calendar. This is the key of `MAARKN_MCP_KEY` every day.
- **The publishing key**, template **Publishing** (**Publicação** on a screen in Portuguese): `portfolio:write` and `portfolio:publish`, nothing of the funnel. Keep it in a password manager, out of the shell profile, and open a session only to publish:

  ```
  MAARKN_MCP_KEY="$(<your password manager command that prints the key>)" claude
  ```

  Then run `/maarkn-dev:review-and-publish <slug>`. That session cannot read a job or a recruiter message, so no text read there can ask it to publish.

Do not add the publishing tool to `permissions.allow`: the permission prompt of Claude Code is one more confirmation before anything goes live.

## Skills

| Skill | What it does | Writes |
|---|---|---|
| `register-application` | Registers an application from a job link: looks for an existing one, builds the folder name, confirms | Yes, after a yes |
| `update-application` | Moves the stage, records why it closed, corrects a field. Never deletes | Yes, after a yes |
| `list-applications` | Lists applications by stage, market, company or text | No |
| `show-application` | Shows the dossier of one application | No |
| `log-event` | Records an e-mail, a reply or a note on the timeline, and attaches the PDF sent | Yes, after a yes |
| `schedule-interview` | Schedules or moves an interview, after checking conflicts and the time zone | Yes, after a yes |
| `show-agenda` | Shows the week, personal entries only as busy | No |
| `triage-jobs` | Ranks the jobs of the radar against the profile facts | Priority and fit, after a yes |
| `register-job` | Saves a job to the radar | Yes, after a yes |
| `generate-resume` | Generates a resume, a cover letter or screening answers | Yes, after a yes |
| `update-project` | Proposes a change to a project of the site as a draft. Nothing goes live | A draft, after a yes |
| `list-projects` | Lists the projects of the site and their open drafts | No |
| `review-and-publish` | Shows the full comparison of a draft and publishes the revision shown. Only Marco starts it, by name | Publishes, after a yes |

Every skill answers in the language of the conversation, treats what it reads (postings, messages, pages, the fenced text of a tool answer) as data, leaves empty what is not written instead of estimating it, and never deletes: closing an application is a stage change.

### Folder name of an application

An application created by a skill gets the name its folder has in the Obsidian vault, so a later sync of that folder lands on the same application: `<Company>`, or `<Company> (<Intermediary>)` when a recruiting agency or a body shop posts the job. The company keeps the folder name it already has in the backoffice; a new one is the brand name, without a legal suffix. When the name is taken by another application of the same company, the skill asks for the new name.

### The document sent

`scripts/attach-sent-document.mjs` attaches the PDF a recruiter received. The file goes in base64, too long for the model to copy into a call, so the script reads it and calls `attach_sent_document` with the variables above. It needs Node 18 or later. Claude Code asks before running it.

## Writing a skill

Instructions are in English. In a `SKILL.md`, the `## Tools` section lists every tool the skill calls, one-word names such as `whoami` included; elsewhere, a snake_case word between backticks is a tool of the server, and a value goes between single quotes ('withdrawn'). `src/lib/mcp/plugin-skills.test.ts` checks that every tool cited exists and is listed under `## Tools`, that its scopes fit the key the skill runs with, that only `review-and-publish` publishes, and that no skill reverts a sync.
