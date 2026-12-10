import { UsagePanel } from '@/features/widgets/llm/UsagePanel'
import { CLAUDE } from '@/features/widgets/llm/claude'
import { CHATGPT } from '@/features/widgets/llm/chatgpt'
import { ViewHead } from './ViewHead'

/** Both providers at full size, so checking a limit is one click from anywhere. */
export function AiView() {
  return (
    <section className="view view--ai">
      <ViewHead title="AI limits" lede="Your Claude and ChatGPT usage, read from the accounts you are signed in to. It refreshes itself while this page is open." />
      <div className="ai-grid">
        <div className="ai-card surface">
          <UsagePanel provider={CLAUDE} sizeName="large" />
        </div>
        <div className="ai-card surface">
          <UsagePanel provider={CHATGPT} sizeName="large" />
        </div>
      </div>
    </section>
  )
}
