# Using T3 Cockpit

[Setup and recovery](../README.md#setup)

Use **Cockpit** at the top of the sidebar to switch between projects and T3’s usual threads. Choose **Inbox** to return to the inbox. Its count includes items needing attention, unread replies and unsent drafts across connected projects.

## Clear the inbox

Cockpit opens to **Inbox** across connected projects. **Needs attention** collects pending questions, approvals, paused workflows and failures. **Unread replies** uses T3’s own visit history. Each row identifies the project and machine when known. Choose **Mark all as read** beside **Unread replies** to clear the listed replies across machines. Drafts and items needing attention stay in the inbox. Opening the inbox alone sends nothing. Offline machines and incomplete workflow results are flagged separately.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/inbox-dark.png">
  <img src="screenshots/inbox-light.png" alt="Demo inbox showing two questions and an approval above two unread replies from projects on Studio and Laptop.">
</picture>

**Drafts** collects unsent new threads and replies saved on this device across connected projects. Select a row to resume the original composer. Sending or clearing a draft removes it from the list. A thread can have both an unread reply and an unsent draft, each counted separately.

For thread questions, **Last response** previews the most recent assistant message before the question, when available in the loaded history. Choose **Answer** to see the context above the form. Use **Show full response** for longer messages.

Select options or type a reply, then choose **Send answer** to submit it to T3. This can resume the agent. Closing the panel keeps your answer while the item stays on this page. Navigating away discards unsent inline answers. If submission is uncertain, check the conversation before trying again.

Use the row link for attachments, existing T3 drafts, child requests, multiple pending requests or questions that cannot be answered here. Permissions and workflow decisions open in their native T3 views.

## Browse projects

Choose **Projects** directly below **Inbox** in the Cockpit sidebar to open the full directory. Its count includes all projects, with copies of the same repository counted once. Search by name, machine or path and filter by **All**, **Needs attention** or **Starred**. Use the star beside a result to add or remove a checkout. For grouped projects, the star’s tooltip identifies the machine. Open the project to star a specific checkout. The Inbox still covers all connected projects. A linked machine may supply only its name. Connect it directly in **Settings → Connections** to see its projects.

The **Starred** section below **Projects** lists your saved shortcuts. Each project’s status and attention count include all connected checkouts of the same repository, even if you starred only one. Use its sort menu to change their order. **Priority** puts projects needing attention first. Choose **Name A–Z**, **Name Z–A** or **Recent activity** (latest open thread update across all connected copies). Choose **Manual** to drag projects by their handles. With a handle focused, press Space, use the arrow keys, then press Space to drop or Escape to cancel. Unstarred projects keep their manual position if starred again. Cockpit remembers the sort and manual order on this device. The project directory and T3’s standard sidebar keep their own order.

Copies with the same repository identity share one row. A machine name appears only for projects on one machine. In the project’s right sidebar, expand **Environments** to switch checkouts. The current machine and folder appear on separate lines under the project title, along with any other machines that need attention. A question or approval takes priority over activity. **Starred** opens a starred copy. Selecting a checkout keeps its environment and project together when you open a thread. An unavailable checkout stays unavailable until it reconnects.

In Cockpit mode, click the project name in a thread’s breadcrumb to return to that checkout’s landing page. With Cockpit off, the same button starts a new thread as usual.

**Draft threads** appears above **Open threads** when the selected checkout has unsent T3 drafts. Select a draft to resume it in the composer. The list follows T3’s sidebar, including drafts with only attachments or a terminal. It excludes empty composers and drafts already sent.

Choose **New thread** to open a blank composer in the selected checkout. Existing drafts stay available. For GitHub projects, the repository name, **Issues** and **Pull requests** at the top of the right sidebar open in your browser.

**Open threads** lists questions and approvals first. Use the **•••** button beside a thread to open T3’s actions, including rename, pin, settle and archive when available.

The project page follows T3’s chat width. Use the **Project activity** button in the top-right corner of the window to toggle the details panel or open it as a popover on narrow screens. Expand **Tracked work**, **Schedules** or **Workflow history** for details. Failed dispatches are visible even when schedules are collapsed.

Workflow questions link directly to the run in T3. Project history shows runs associated with the selected project on that machine. Follow a link to inspect the evidence and respond in T3. Opening Cockpit sends no answers and starts no agent.

## Work with a PM

1. Select a checkout and choose **Setup PM**. Choose **Existing thread** to preview a top-level conversation. To start fresh, choose **New thread** and **Draft new PM**. Check the environment, model and permissions in T3. When you send the draft, Cockpit automatically saves the new thread as your PM on this device.
2. For an existing thread, choose **Use as my PM** to remember it on this device. Open **PM settings** (•••) beside **Project manager** to choose **Change PM**, **Draft new PM** or **Forget PM**. A new PM draft replaces the current PM only when you send it. These shortcuts don’t change T3 pins, shared PM assignments or schedules.
3. The brief shows **Next**, **Goal** and **Watch** when available from labeled lines in completed replies. Select the thread name beside **Project manager** to open the conversation. A brief cannot establish approval or completion.
4. **Ask PM** sends the selected question to your PM immediately. The two setup shortcuts work the same way. If the PM is busy, Cockpit opens the thread with an unsent draft. If a draft is already there, Cockpit keeps it and leaves the new question unsent.
5. **Set up project files** disappears when the PM’s checkout contains `.project/overview.md`, `.project/goals.md` and `.project/rules.md`. Choose **Ignore project files** in **PM settings** to skip this check and hide the button for this checkout on this device, even if you change PM threads.
6. **Set up check-ins** disappears for an enabled, unblocked recurring T3 schedule targeting the PM thread. The next check-in appears under **Project manager**. Use the play button beside it to run that check-in immediately. Hover over the relative time to see the full local date and time, or select it to open the schedule in T3. For private schedules that Cockpit cannot read, **Hide check-in setup button** hides the shortcut for this PM on this device.

Both setup actions remain available under **Ask PM → Setup**. They ask for proposals and leave file and schedule changes for review. Changing these preferences leaves files and schedules untouched.

**Set up check-ins** asks the PM to propose a schedule and a [recurring prompt](../src/work/pm-check-in.txt) for review. Once you agree on the plan and limits, the PM can act without asking again. Each check-in verifies results, then tries to unblock work, resume a stalled task or start the highest-priority ready task, in that order. If a task needs your decision, the PM can advance independent work.

The PM reuses a suitable work thread or starts one, keeping one active by default. Investigation, implementation, testing and review stay there. The worker resolves routine issues and returns evidence or a specific blocker. The PM reports **Goal**, **Next** and **Watch** in three lines with relevant thread links, aiming for under 75 words. **Check progress** only requests a status report.

**Existing check-ins** keep their saved prompt and permissions after a Cockpit update. Use **Ask PM → Setup → Set up check-ins** to propose an update in place, or select **Next check-in** to edit the prompt in T3. Keep the project's agreed limits and avoid creating a second schedule.

**Tracked work** saves a brief or issue URL. Use **Draft thread** to open the brief in T3, or tick it off and reopen or remove it later. Tracking alone starts no work. Stars, tracked work and PM shortcuts live in local storage. Keep secrets out of briefs.

## Run an optional feature workflow

1. Enable T3 Workflows on the chosen machine. Expand **Feature workflow** on a tracked item. Review [cockpit-feature.ts](../workflows/cockpit-feature.ts), then use **Copy definition** and **Open definitions** to add that file in T3. Preserve other definitions. The workflow has no triggers.
2. Reopen the item. Cockpit checks the source, loaded revision, version and triggers before offering **Copy command**. Review the command and run it in a POSIX shell with the T3 CLI on that machine. Shell history can retain the brief. Each tracked item has a stable start key. Check T3’s run history before retrying.
3. Intake waits for a decision before spending model credits. Choosing **Plan** starts a planning turn. Verify the environment, checkout path, plan and permissions before **Proceed**. Implementation uses the project root. T3 queues this workflow per environment and project. A reported commit leads to a separate QA conversation. A matching QA report leads to a final review.
4. Verify the actual checkout, clean Git revision, tests and QA evidence independently. T3 targets the project root by ID. The supplied path is a prompt constraint, and the reported SHA is a claim. The workflow records a review candidate only. It grants no permission to publish, merge or deploy.

## Schedules

Expand **Schedules** for the selected PM thread, or for the project when no PM is selected. Choose **Open all schedules** for the environment. Dispatch status describes sending a task. It cannot establish that work finished. Check for existing schedules before setting up similar tasks. Cockpit does not migrate data or install scheduled tasks.

### Limits on unattended work

The prompt describes what the PM should do. T3 permissions determine what it can do. A prompt alone cannot enforce an action limit or guarantee that a retry is safe.

Checked builds test the pinned server using in-memory fixtures. The [scheduled task probe](../integration/check-in.test.patch) reproduces a send after an unreadable queue. The [workflow test](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/server/src/workflows/Workflows.test.ts#L1547-L1582) demonstrates extra correction turns. [Continuing a thread](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/server/src/workflows/WorkflowAgentThreads.ts#L181-L207) also keeps its permissions. Recheck these limits on upgrades. For actions that cannot safely repeat, use an independently enforced action limit, verifiable receipts and recovery without replay.
