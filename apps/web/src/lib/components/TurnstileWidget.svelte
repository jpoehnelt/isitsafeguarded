<script lang="ts">
	let { siteKey }: { siteKey: string } = $props();
</script>

<svelte:head>
	{#if siteKey.length > 0}
		<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
	{/if}
</svelte:head>

{#if siteKey.length > 0}
	<div
		class="cf-turnstile"
		data-sitekey={siteKey}
		data-theme="auto"
		data-size="flexible"
		data-appearance="interaction-only"
	></div>
{/if}
