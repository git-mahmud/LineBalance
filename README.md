import Link from "next/link";

export const metadata = {
  title: "LineBalance — Documentation",
};

export default function DocsPage() {
  return (
    <main>
      <article className="docs-wrap">
        <p>
          <Link href="/">← Back to app</Link>
        </p>
        <h1>LineBalance</h1>
        <p>
          Finds the slowest garment sewing operation and suggests a skill-aware
          reassignment when operators are absent. Built by{" "}
          <strong>StarkSolutions</strong> for{" "}
          <strong>SEU CS Spark 2026 (Round 1)</strong>. Domain A — SDG 8
          (Decent Work and Economic Growth), UN target 8.2.
        </p>

        <h2>Demo logins</h2>
        <p>
          Password for all demo accounts: <code>demo123</code>
        </p>
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Email</th>
              <th>Permissions</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Admin</td>
              <td>
                <code>admin@demo.test</code>
              </td>
              <td>Create lines, configure operations, operators, and skills</td>
            </tr>
            <tr>
              <td>Line supervisor</td>
              <td>
                <code>supervisor@demo.test</code>
              </td>
              <td>
                Mark attendance, set daily target, generate and accept/reject
                plans
              </td>
            </tr>
            <tr>
              <td>Time-study operator</td>
              <td>
                <code>timer@demo.test</code>
              </td>
              <td>Record cycle timings with the phone stopwatch</td>
            </tr>
          </tbody>
        </table>

        <h2>Calculations</h2>
        <ul>
          <li>
            <strong>Observed time</strong> = average of recorded timings
          </li>
          <li>
            <strong>Standard time</strong> = observed × (rating / 100) × (1 +
            allowance / 100)
          </li>
          <li>
            <strong>Takt time</strong> = (working hours × 3600) ÷ target pieces
          </li>
          <li>
            <strong>Capacity per hour</strong> = floor(3600 ÷ longest station
            time)
          </li>
          <li>
            <strong>Balance rate</strong> = total standard time ÷ (operators ×
            longest station time) × 100
          </li>
          <li>
            <strong>&quot;Before&quot; baseline</strong> = each present operator
            stays on their main (first) skill (0 if a step has nobody).
          </li>
        </ul>

        <h2>Suggestion rules (no AI)</h2>
        <ol>
          <li>Keep only operators who are marked present.</li>
          <li>
            Assign operations with the fewest skilled operators first.
          </li>
          <li>
            Combine an uncovered step with a neighbouring step if both use the
            same machine type and the assigned operator has both skills.
          </li>
          <li>
            Send spare operators to the current bottleneck if they have the
            required skills and a machine is free.
          </li>
          <li>
            If no valid plan exists, warn clearly and name the missing step.
          </li>
        </ol>
        <p>
          This finds a workable plan, not necessarily the global optimum. No AI
          runs inside the application.
        </p>

        <h2>Architecture &amp; security</h2>
        <ul>
          <li>
            <strong>Next.js App Router</strong> serves the bilingual (English
            &amp; Bangla) frontend and serverless API route handlers on{" "}
            <strong>Vercel</strong>.
          </li>
          <li>
            <strong>Supabase Cloud (PostgreSQL)</strong> stores normalized
            lines, operations, operators, skills, timings, plans, and user
            accounts.
          </li>
          <li>
            <strong>Security:</strong> Row Level Security (RLS) is enabled on
            all tables with direct anonymous client access revoked; passwords
            are stored as salted <code>scrypt</code> hashes; sessions use
            HMAC-SHA256 signed tokens verified server-side along with role
            checks on every API call.
          </li>
        </ul>

        <h2>System setup</h2>
        <p>
          Requires Node.js 20 or newer. Run <code>supabase/schema.sql</code> and{" "}
          <code>supabase/seed.sql</code> in Supabase, then <code>npm ci</code>,
          copy <code>.env.example</code> to <code>.env.local</code>, fill in the
          values and run <code>npm run dev</code>. Tests:{" "}
          <code>npm test</code>.{" "}
          <a href="https://github.com/git-mahmud/LineBalance">Source code</a>.
        </p>

        <h2>Third-party libraries and services</h2>
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Use</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Next.js &amp; React</td>
              <td>Full-stack web framework, UI, and API route handlers</td>
            </tr>
            <tr>
              <td>
                <code>@supabase/supabase-js</code>
              </td>
              <td>Server-side client for Supabase Cloud PostgreSQL</td>
            </tr>
            <tr>
              <td>Supabase Cloud</td>
              <td>Managed PostgreSQL database and RLS security</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Free-tier HTTPS hosting and serverless deployment</td>
            </tr>
          </tbody>
        </table>

        <h2>Simulated data</h2>
        <p>
          All lines, operation times, operator codes (<code>OP-01</code> to{" "}
          <code>OP-06</code>), skills, and demo accounts are{" "}
          <strong>made up (synthetic)</strong>. No real factory or personal data
          is used. Output figures are estimates, not measured production
          results.
        </p>

        <h2>AI tool disclosure</h2>
        <ul>
          <li>
            <strong>Claude (Anthropic):</strong> Helped draft the product
            specification, initial Express prototype, calculation rules, tests,
            design, documentation, faster data loading, sample-product SQL and video editing.
          </li>
          <li>
            <strong>Antigravity / Gemini:</strong> Assisted with migrating the
            backend to Next.js App Router, designing the Supabase Cloud schema
            and RLS security, adapting the frontend, and creating the project
            tracker documentation.
          </li>
          <li>
            <strong>ElevenLabs:</strong> AI voice-over for the demo video.
          </li>
          <li>
            <strong>Team StarkSolutions:</strong> Product idea, domain design,
            logo, Supabase/Vercel deployment, testing, and demo video.
          </li>
        </ul>

        <h2>Limitations</h2>
        <ul>
          <li>Results depend on accurate timings and skill records.</li>
          <li>
            Fatigue, machine breakdowns, rework, and material delays are not
            modelled in the first version.
          </li>
          <li>Estimated capacity can differ from real output.</li>
          <li>No login rate limiting is implemented in this version.</li>
          <li>The app has not been field-tested in a real garment factory.</li>
        </ul>
      </article>
    </main>
  );
}
