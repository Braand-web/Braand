---
name: build-and-validate-saas-prototypes
description: Build, test, and publish a realistic SaaS prototype with demo data.
---
# Build and Validate SaaS Prototypes

This skill covers turning a validated SaaS concept into a navigable prototype with representative workflows, demo data, and a public test deployment. It does not replace production authentication, backend persistence, AI integration, security review, or real user validation.

## When to Use

Use when the person asks to build the SaaS functionality, create a demo account, make a clickable MVP, publish an app for testing, or verify multiple product modules end to end.

## Procedure

1. Convert the agreed product plan into a module checklist and define the demo user's data, primary journeys, and honest prototype limitations.
2. Build the smallest coherent app structure first: login/demo entry, dashboard, navigation, shared styles, and local data/state handling.
3. Implement each requested module with realistic sample content and complete user flows, including success states, empty states, and printable/exportable outputs where promised.
4. Add safety-sensitive transformations explicitly. For clinical or educational text, anonymize names and ages comprehensively and state whether processing is local or server-side.
5. Test in the browser module by module: enter the demo account, create or generate content from real-looking input, navigate outputs, submit forms, and verify state changes.
6. After every code fix, force a fresh browser load when scripts may be cached, then replay the affected workflow from its initial state.
7. Test dynamic interfaces after re-rendering. Reattach event handlers or use delegated handlers so buttons rendered after initialization still work.
8. Verify edge cases exposed by the prototype, such as fewer-than-expected questions, multi-word names after titles, timers, completed submissions, and persisted sessions.
9. Publish with `mcp_agents.publish_app`, rerun if publication detects an intended concurrent file change, then open the public URL in the browser and test the demo entry point online.
10. Report the public URL, demo access path, modules verified, known prototype limitations, and any remaining production work. Never describe local simulation as production AI or local storage as server persistence.

## Pitfalls

- Test the complete journey rather than only checking that pages render, because state, event handlers, and generated output often fail after interaction.
- Force a cache-busting reload after JavaScript edits, because the browser may continue executing an older script at the same URL.
- Make anonymization cover all words in a person name and associated ages, because matching only the first token can leak identifying information.
- Keep generated content traceable to its input when presenting educational answers, because unsupported answers undermine trust.
- Use realistic demo data without implying real users or clinical records, because fabricated activity and sensitive data create misleading validation signals.
- Treat publication as incomplete until the public URL and demo flow are tested, because a successful upload does not prove the served app works.
- Make prototype limitations visible in the product and handoff, because users must distinguish simulated generation and device-local storage from production infrastructure.

## Verification

Open the published app, enter the demo account, complete one representative workflow in every module, and confirm the resulting state or output is visible after navigation or refresh where persistence is claimed.
