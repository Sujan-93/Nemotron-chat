# Background work in V7.7.1

Use UPGRADE.md for installation. The lockfile is included.

For a saved chat, keep the page open until the question has been saved and accepted by the chat endpoint. Stopping the live view or closing a tab can leave an accepted task running on the server. Reopen the same chat with the same workspace key to retrieve a saved result. Temporary chats have no server-side history recovery.

The chat handler has a 270-second execution budget inside a 300-second function configuration. Network, quota, storage and host limits can interrupt work. A permanent answer must still match the original saved question and position. Long-running workspace jobs use a separate database-backed workflow.

Server-side PowerPoint storage needs a database role that can create the required tables. Check the generated file in the target presentation software. Preview and export rendering can differ. For deployment testing, use a short deck with an explicit slide count and verify the saved download after reopening the chat.
