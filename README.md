# Catch

Catch is a rabbit who sits on the right of your Claude chats. While Claude writes code, he counts what changed. Press **Catch me up** and he tells you what's different now, out loud, with pictures, in about half a minute.

He's for people who approve code but don't want to read it.

## Add him

You need a Mac or a Windows PC, the Claude desktop app, and a Claude plan. Update the app first: he needs a version from 24 December 2026 or later. He speaks English.

On Windows you also need [Git for Windows](https://git-scm.com/downloads/win), and a normal Windows chat, not one inside WSL.

1. In the app's Code tab, click **+** next to the message box, then **Plugins**, then **Add marketplace**. Enter `playingcatchup/catch`.
2. Click **Add plugin** and pick **Catch**.
3. Start a new chat and type `/catch`. He opens on the right.
4. If you were sent an invite, type `/catch code` and paste it. Now he has his real voice.

From a terminal it's one line, with Claude Code 2.1.358 or newer:

```bash
claude plugin install catch --marketplace playingcatchup/catch
```

## Use him

- **Catch me up** explains what changed since you last looked.
- **Right-click** anything in the chat, then **Catch, explain this**.
- **Ask in your own words**: `/catch how does our login work?` He finds the code himself, even old code.

He never makes a sound until you press **Show me**.

## His voice

With an invite, he tells you five stories a day in his own voice. After that, or without an invite, your computer's own voice reads them. Everything else works the same.

## What he sees, and where it goes

- He thinks on your own Claude plan, on your computer. He reads this chat and the code that changed in it.
- If you ask about older code, he searches the projects in your home folder. He only reads. He skips files and folders that look like they hold keys or passwords, and he stays out of Documents, Desktop, Downloads and, on Windows, OneDrive, unless your chat is open in a project there.
- With an invite, the lines he's about to say go to CatchUp's server, which passes them to ElevenLabs to be spoken. Your code and your chat don't. CatchUp's server keeps who asked, when, and how many letters, not the words. ElevenLabs keeps the spoken lines in CatchUp's account, so the CatchUp team could see them there.
- Without an invite, nothing is sent to CatchUp at all.
- On Windows he speaks through PowerShell and Windows' own player. The line he's saying sits in your temp folder while it plays, and is deleted after. If you stop him halfway, it's deleted the next time he speaks, once it's an hour old.

## If something's wrong

Type `/catch check`. It says which version you have, whether his sound plays, and how his last story went. It has nothing in it about your work, so you can send it to whoever invited you.

## Update or remove him

```bash
claude plugin update catch@playingcatchup
```

```bash
claude plugin uninstall catch@playingcatchup
```
