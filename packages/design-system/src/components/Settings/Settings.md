# Contextual settings

Use SettingsPage inside the existing workspace shell for contextual workspace and object preferences. Provide a back link, clear title and short purpose statement. Supply the object name, type and masked identifier as context for object settings.

Use SettingsSection for groups of related rows and give each group a customer-facing purpose. Use section guidance to identify scope. Personal preferences follow the user. Shared changes affect the business or object and must be authorised by the application. SettingsRow provides a semantic group with a heading and optional description. Give every input or link its own accessible name. Connect additional input restrictions and validation through the control's hint and error APIs.

Use Checkbox for immediate binary preferences, Select for immediate supported choices, and a link for dedicated settings or a connected journey. A read-only value can be rendered as text. Use an explicit update action for a field or group that needs validation. Confirm complex or controlled changes in their owning journey. Keep primary workspace actions visually dominant. Use a secondary link action with the settings cog, visible text when space permits and a contextual accessible name at all widths.

Use the empty state when a workspace has no applicable settings. Keep future settings in the product inventory ([Ledger Bank Workspace Settings V1](../../../../../docs/architecture/workspace-settings-v1.md)). Use the workspace identity in navigation throughout. Avoid a global settings hub, links to unfinished destinations and a page-wide save action. The pattern uses existing theme tokens and stacks controls under text on narrow screens.
