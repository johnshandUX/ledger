# Page header

PageHeader is the shared composition for a workspace page's existing content header. The application shell's WorkspaceHeader owns the navigation toggle and workspace name. Place PageHeader inside the workspace content.

Pass the page heading and any supporting description or context together as the required identity. Use utilityActions for directly available configuration actions and primaryActions for customer tasks. Place the most important task last in primaryActions so it sits rightmost in the wide layout. Omit absent groups. DOM and keyboard order follow identity, utilities and primary actions.

Use the existing Ledger Button treatment for actions. Use a link for navigation and a button for a task on the current page. For a labelled icon utility, use the page header utility action and utility label styles, provide a contextual accessible name, hide the icon from assistive technology, and provide a tooltip when helpful. Compact utilities keep a 44 × 44px minimum target. Do not put a primary task in the utility group or abbreviate task labels to fit.

At more than 42rem of available header width, identity is left and action groups are right. At 42rem or less, identity and utilities share the first row. Descriptions remain under the title, and primary actions occupy the next row. A single button or button-styled link fills the row. Multiple actions wrap and retain their labels. Action groups do not reserve vertical space when omitted. This breakpoint follows the settings pattern's compact-width convention and responds to the content width after navigation and page insets.

Use the existing page heading typography and theme tokens. Break unusually long unspaced identifiers only when needed. Verify against the Storybook layouts and both themes when adopting the pattern. The composition is server-safe and leaves navigation, state and permission checks to its consumers.
