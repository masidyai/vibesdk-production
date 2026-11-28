export interface StudioProject {
	name: string;
	location: string;
	year: string;
	summary: string;
}

export interface StudioSpec {
	brand: string;
	contactEmail: string;
	headline: string[];
	intro: string;
	primaryCta: string;
	secondaryCta: string;
	location: string;
	projects: StudioProject[];
}

export const DEFAULT_SPEC: StudioSpec = {
	brand: 'Morrow Atelier',
	contactEmail: 'studio@example.com',
	headline: ['A quieter', 'kind of home.'],
	intro:
		'Architecture shaped by place, made for everyday life, and designed to feel at ease for generations.',
	primaryCta: 'Explore our work',
	secondaryCta: 'Begin a conversation',
	location: 'Copenhagen · Denmark',
	projects: [
		{
			name: 'Stillwater House',
			location: 'North Zealand, Denmark',
			year: '2026',
			summary: 'A sheltered home arranged around the changing light of the coast.',
		},
		{
			name: 'The Long Table',
			location: 'Aarhus, Denmark',
			year: '2025',
			summary: 'A former workshop reimagined as a generous place to gather.',
		},
		{
			name: 'Field Notes',
			location: 'Skagen, Denmark',
			year: '2024',
			summary: 'A compact retreat set low into the landscape of the dunes.',
		},
	],
};

export function renderPage(spec: StudioSpec = DEFAULT_SPEC): string {
	const safeSpec = JSON.stringify(spec).replace(/</g, '\\u003c');
	const safeTitle = spec.brand.replace(/[&<>]/g, (character) => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
	})[character] ?? character);

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="theme-color" content="#e9e6de">
	<meta name="description" content="Independent architecture shaped by place and made for everyday life.">
	<title>${safeTitle} — Architecture for everyday life</title>
	<style>
		:root {
			color-scheme: light;
			--paper: #e9e6de;
			--paper-bright: #f3f0e9;
			--ink: #1d2722;
			--ink-soft: #59635b;
			--olive: #6f796c;
			--clay: #a4634d;
			--line: rgba(29, 39, 34, .18);
			--serif: "Iowan Old Style", "Baskerville", "Palatino Linotype", Georgia, serif;
			--sans: "Helvetica Neue", Helvetica, Arial, sans-serif;
		}
		* { box-sizing: border-box; }
		html { scroll-behavior: auto; background: var(--paper); }
		body { margin: 0; color: var(--ink); background: var(--paper); font-family: var(--sans); -webkit-font-smoothing: antialiased; }
		a, button { color: inherit; }
		a { text-decoration: none; }
		button { font: inherit; }
		::selection { color: var(--paper-bright); background: var(--clay); }
		:focus-visible { outline: 2px solid var(--clay); outline-offset: 5px; }
		.skip-link { position: fixed; z-index: 20; top: 12px; left: 12px; padding: 12px 16px; color: white; background: var(--ink); transform: translateY(-160%); }
		.skip-link:focus { transform: translateY(0); }
		.shell { width: min(100% - 112px, 1440px); margin-inline: auto; }
		.topbar { position: absolute; z-index: 5; top: 0; left: 0; width: 100%; padding: 27px 0; }
		.topbar__inner { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding-bottom: 22px; }
		.wordmark { display: inline-flex; align-items: center; gap: 12px; font-size: 13px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; }
		.wordmark__seal { display: grid; width: 29px; height: 29px; place-items: center; border: 1px solid currentColor; border-radius: 50%; font-family: var(--serif); font-size: 15px; font-weight: 400; letter-spacing: 0; }
		.nav { display: flex; align-items: center; gap: 37px; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; }
		.nav a, .text-link { transition: color .25s ease; }
		.nav a:hover, .text-link:hover { color: var(--clay); }
		.nav__contact { border-bottom: 1px solid currentColor; padding-bottom: 5px; }
		.hero { position: relative; display: grid; min-height: min(900px, 100svh); grid-template-columns: minmax(340px, .84fr) minmax(0, 1.16fr); align-items: center; gap: 3.5vw; padding-top: 120px; padding-bottom: 62px; overflow: hidden; }
		.hero__copy { position: relative; z-index: 2; padding: 44px 0 32px; }
		.eyebrow { display: flex; align-items: center; gap: 12px; margin: 0 0 25px; color: var(--ink-soft); font-size: 10px; letter-spacing: .18em; line-height: 1.5; text-transform: uppercase; }
		.eyebrow::before { width: 27px; height: 1px; background: var(--clay); content: ""; }
		.hero h1 { max-width: 700px; margin: 0; font-family: var(--serif); font-size: clamp(62px, 7.6vw, 118px); font-weight: 400; letter-spacing: -.065em; line-height: .91; }
		.hero h1 span { display: block; color: var(--olive); font-style: italic; font-weight: 400; }
		.hero__intro { max-width: 380px; margin: 30px 0 0; color: var(--ink-soft); font-size: 14px; line-height: 1.85; }
		.hero__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 26px; margin-top: 32px; }
		.button { display: inline-flex; min-height: 48px; align-items: center; justify-content: center; gap: 16px; padding: 0 19px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper-bright); font-size: 10px; letter-spacing: .12em; text-transform: uppercase; transition: background .25s ease, color .25s ease, border-color .25s ease; }
		.button:hover { border-color: var(--clay); background: var(--clay); }
		.button__arrow { font-size: 16px; line-height: 1; }
		.text-link { border-bottom: 1px solid var(--line); padding-bottom: 5px; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
		.hero__meta { display: flex; gap: 35px; margin-top: 68px; color: var(--ink-soft); font-size: 9px; letter-spacing: .13em; line-height: 1.7; text-transform: uppercase; }
		.hero__meta strong { display: block; margin-bottom: 5px; color: var(--ink); font-size: 10px; font-weight: 500; }
		.hero__visual { position: relative; min-width: 0; height: min(690px, 72vh); min-height: 500px; background: radial-gradient(ellipse at 48% 42%, #d7d1c5 0, #c8c3b6 37%, #9da196 100%); }
		.hero__visual::before { position: absolute; z-index: 1; inset: 0; background: linear-gradient(90deg, rgba(233, 230, 222, .22), transparent 28%, transparent 76%, rgba(29, 39, 34, .08)), linear-gradient(0deg, rgba(29, 39, 34, .15), transparent 28%); content: ""; pointer-events: none; }
		.hero__canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
		.scene-fallback { position: absolute; inset: 0; overflow: hidden; background: linear-gradient(155deg, transparent 48%, rgba(244, 241, 233, .75) 49% 59%, transparent 60%), linear-gradient(90deg, transparent 20%, #8c9389 20% 27%, transparent 27% 62%, #737d72 62% 69%, transparent 69%); }
		.hero__canvas[data-failed="true"] { display: none; }
		.scene-label { position: absolute; z-index: 2; display: flex; align-items: center; gap: 9px; color: rgba(29, 39, 34, .75); font-size: 9px; letter-spacing: .14em; text-transform: uppercase; pointer-events: none; }
		.scene-label::before { width: 6px; height: 6px; border-radius: 50%; background: var(--clay); content: ""; }
		.scene-label--top { top: 25px; left: 25px; }
		.scene-label--bottom { right: 25px; bottom: 25px; }
		.scene-index { position: absolute; z-index: 2; right: 24px; top: 23px; color: rgba(29, 39, 34, .65); font-family: var(--serif); font-size: 13px; font-style: italic; }
		.scroll-note { position: absolute; z-index: 2; left: 25px; bottom: 25px; display: flex; align-items: center; gap: 10px; color: rgba(29, 39, 34, .75); font-size: 9px; letter-spacing: .14em; text-transform: uppercase; }
		.scroll-note__line { display: block; width: 34px; height: 1px; background: var(--clay); }
		.intro { display: grid; grid-template-columns: .5fr 1.5fr; gap: 7vw; padding-block: 145px 155px; border-top: 1px solid var(--line); }
		.intro__side { padding-top: 12px; }
		.intro__side p { margin: 0; color: var(--ink-soft); font-size: 10px; letter-spacing: .15em; line-height: 1.7; text-transform: uppercase; }
		.intro__main h2 { max-width: 980px; margin: 0; font-family: var(--serif); font-size: clamp(39px, 5.2vw, 77px); font-weight: 400; letter-spacing: -.045em; line-height: 1.06; }
		.intro__main h2 em { color: var(--olive); font-weight: 400; }
		.intro__bottom { display: flex; align-items: flex-end; justify-content: space-between; gap: 30px; margin-top: 42px; }
		.intro__bottom p { max-width: 390px; margin: 0; color: var(--ink-soft); font-size: 13px; line-height: 1.85; }
		.section-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 28px; }
		.section-heading h2 { margin: 0; font-family: var(--serif); font-size: clamp(40px, 5vw, 70px); font-weight: 400; letter-spacing: -.055em; line-height: .98; }
		.section-heading__count { margin: 0 0 5px; color: var(--ink-soft); font-size: 10px; letter-spacing: .14em; text-transform: uppercase; }
		.work { padding-block: 0 145px; }
		.project-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
		.project-card { min-width: 0; }
		.project-card__art { position: relative; display: grid; min-height: 355px; place-items: center; overflow: hidden; background: #d3cfc5; }
		.project-card__art::before, .project-card__art::after { position: absolute; content: ""; }
		.project-card__art--0 { background: linear-gradient(155deg, #bac0b3, #8c9386 54%, #6f786e); }
		.project-card__art--0::before { bottom: 0; left: 4%; width: 92%; height: 27%; border-radius: 50% 50% 0 0; background: rgba(42, 55, 47, .28); }
		.project-card__art--0::after { top: 23%; left: 27%; width: 47%; height: 45%; border: 10px solid rgba(237, 232, 220, .88); border-bottom-width: 18px; background: linear-gradient(90deg, rgba(49, 66, 57, .62) 49%, rgba(222, 215, 200, .2) 50%); box-shadow: 30px 25px 0 -18px rgba(238, 233, 221, .65); }
		.project-card__art--1 { background: linear-gradient(150deg, #d6c6b1, #a48669 60%, #6e6052); }
		.project-card__art--1::before { top: 20%; left: 18%; width: 65%; height: 53%; border: 12px solid rgba(237, 229, 214, .88); background: linear-gradient(90deg, rgba(82, 70, 56, .28), rgba(58, 65, 55, .62)); box-shadow: 24px 18px 0 -9px rgba(36, 44, 37, .27); }
		.project-card__art--1::after { right: 17%; bottom: 14%; width: 42%; height: 12%; border-radius: 50%; background: rgba(31, 38, 32, .3); filter: blur(9px); }
		.project-card__art--2 { background: linear-gradient(155deg, #c8c3b8, #92978d 57%, #626c63); }
		.project-card__art--2::before { top: 17%; left: 21%; width: 58%; height: 57%; background: linear-gradient(90deg, #dad4c7 0 11%, transparent 11% 89%, #d6d0c4 89%), linear-gradient(0deg, #8b9388 0 12%, transparent 12% 82%, #e8e2d6 82%); clip-path: polygon(0 10%, 50% 0, 100% 10%, 100% 100%, 0 100%); }
		.project-card__art--2::after { top: 30%; left: 33%; width: 34%; height: 38%; border: 7px solid rgba(238, 232, 221, .82); background: linear-gradient(90deg, rgba(56, 70, 60, .55) 49%, rgba(192, 186, 172, .3) 50%); }
		.project-card__art-label { position: absolute; z-index: 1; top: 18px; left: 19px; color: rgba(255,255,255,.86); font-size: 9px; letter-spacing: .15em; text-transform: uppercase; }
		.project-card__info { display: grid; grid-template-columns: 1fr auto; gap: 10px; padding: 17px 1px 0; }
		.project-card__info h3 { margin: 0; font-family: var(--serif); font-size: 24px; font-weight: 400; letter-spacing: -.025em; }
		.project-card__info p { grid-column: 1; margin: 5px 0 0; color: var(--ink-soft); font-size: 11px; line-height: 1.7; }
		.project-card__year { color: var(--ink-soft); font-size: 10px; letter-spacing: .1em; }
		.studio { display: grid; grid-template-columns: 1.05fr .95fr; min-height: 560px; background: #26332c; color: var(--paper-bright); }
		.studio__visual { position: relative; min-height: 480px; overflow: hidden; background: radial-gradient(ellipse at 57% 42%, #83887a 0, #4f5c50 47%, #28352e 100%); }
		.studio__visual::before { position: absolute; inset: 13% 12%; border: 1px solid rgba(236,232,223,.3); background: linear-gradient(135deg, transparent 47%, rgba(226,217,199,.12) 48% 50%, transparent 51%), linear-gradient(90deg, transparent 25%, rgba(226,217,199,.16) 25.3% 25.7%, transparent 26% 74%, rgba(226,217,199,.16) 74.3% 74.7%, transparent 75%); content: ""; }
		.studio__visual::after { position: absolute; top: 24%; left: 25%; width: 50%; height: 49%; border: 1px solid rgba(237,232,221,.65); background: linear-gradient(90deg, rgba(237,232,221,.12) 49.5%, rgba(237,232,221,.52) 50%, rgba(237,232,221,.12) 50.5%), linear-gradient(0deg, transparent 48%, rgba(237,232,221,.5) 49.7% 50.3%, transparent 52%); box-shadow: 28px 28px 0 rgba(18,28,21,.22); content: ""; }
		.studio__copy { display: flex; flex-direction: column; justify-content: center; padding: 85px clamp(35px, 7vw, 105px); }
		.studio__copy .eyebrow { color: rgba(243,240,233,.63); }
		.studio__copy h2 { max-width: 540px; margin: 0; font-family: var(--serif); font-size: clamp(42px, 5vw, 69px); font-weight: 400; letter-spacing: -.05em; line-height: 1.02; }
		.studio__copy h2 em { color: #b7bda9; font-weight: 400; }
		.studio__copy p { max-width: 390px; margin: 25px 0 0; color: rgba(243,240,233,.7); font-size: 13px; line-height: 1.9; }
		.studio__link { width: fit-content; margin-top: 31px; border-color: rgba(243,240,233,.42); }
		.contact { display: flex; align-items: flex-end; justify-content: space-between; gap: 30px; padding-block: 130px 115px; }
		.contact .eyebrow { margin-bottom: 21px; }
		.contact h2 { max-width: 820px; margin: 0; font-family: var(--serif); font-size: clamp(52px, 8.3vw, 120px); font-weight: 400; letter-spacing: -.07em; line-height: .88; }
		.contact h2 em { color: var(--clay); font-weight: 400; }
		.contact__action { flex: 0 0 auto; padding-bottom: 8px; }
		.footer { border-top: 1px solid var(--line); padding: 24px 0 29px; }
		.footer__inner { display: flex; align-items: center; justify-content: space-between; gap: 20px; color: var(--ink-soft); font-size: 9px; letter-spacing: .12em; text-transform: uppercase; }
		.footer__links { display: flex; gap: 22px; }
		@media (min-width: 1700px) { .hero { min-height: 920px; } .hero__visual { height: 730px; } }
		@media (max-width: 1000px) {
			.shell { width: min(100% - 64px, 1440px); }
			.hero { grid-template-columns: minmax(300px, .9fr) minmax(0, 1.1fr); gap: 2vw; }
			.hero h1 { font-size: clamp(60px, 8.2vw, 92px); }
			.hero__visual { min-height: 430px; height: 58vh; }
			.project-card__art { min-height: 280px; }
			.studio__copy { padding-inline: 48px; }
		}
		@media (max-width: 700px) {
			.shell { width: calc(100% - 40px); }
			.topbar { padding-top: 17px; }
			.topbar__inner { padding-bottom: 16px; }
			.wordmark { font-size: 11px; }
			.nav { gap: 17px; font-size: 9px; }
			.nav__link--optional { display: none; }
			.hero { display: flex; min-height: auto; flex-direction: column; align-items: stretch; gap: 29px; padding-top: 132px; padding-bottom: 55px; }
			.hero__copy { padding: 0; }
			.eyebrow { margin-bottom: 19px; font-size: 9px; }
			.hero h1 { max-width: 520px; font-size: clamp(58px, 15vw, 88px); }
			.hero__intro { max-width: 420px; margin-top: 21px; font-size: 13px; }
			.hero__actions { gap: 18px; margin-top: 24px; }
			.button { min-height: 45px; padding-inline: 15px; font-size: 9px; }
			.hero__meta { gap: 22px; margin-top: 35px; }
			.hero__visual { height: min(114vw, 520px); min-height: 360px; }
			.scene-label--top { top: 17px; left: 15px; font-size: 8px; }
			.scene-label--bottom { right: 15px; bottom: 15px; font-size: 8px; }
			.scroll-note { display: none; }
			.intro { grid-template-columns: 1fr; gap: 25px; padding-block: 86px 92px; }
			.intro__main h2 { font-size: clamp(41px, 11vw, 64px); }
			.intro__bottom { align-items: flex-start; flex-direction: column; gap: 22px; margin-top: 25px; }
			.work { padding-bottom: 90px; }
			.section-heading { align-items: flex-start; flex-direction: column; gap: 12px; margin-bottom: 21px; }
			.section-heading h2 { font-size: 49px; }
			.project-grid { grid-template-columns: 1fr; gap: 31px; }
			.project-card__art { min-height: 390px; }
			.studio { grid-template-columns: 1fr; }
			.studio__visual { min-height: 340px; }
			.studio__copy { padding: 57px 26px 62px; }
			.studio__copy h2 { font-size: 52px; }
			.contact { align-items: flex-start; flex-direction: column; padding-block: 91px 83px; }
			.contact h2 { font-size: clamp(59px, 15vw, 88px); }
			.footer__inner { align-items: flex-start; flex-direction: column; }
		}
		@media (max-width: 420px) {
			.shell { width: calc(100% - 32px); }
			.nav { gap: 13px; }
			.nav__link--contact { display: none; }
			.hero { padding-top: 119px; }
			.hero h1 { font-size: 57px; }
			.hero__visual { min-height: 325px; }
			.project-card__art { min-height: 330px; }
			.footer__links { gap: 15px; }
		}
		@media (prefers-reduced-motion: reduce) {
			*, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; }
		}
	</style>
	<script type="importmap">
	{
		"imports": {
			"react": "https://esm.sh/react@18.3.1",
			"react/jsx-runtime": "https://esm.sh/react@18.3.1/jsx-runtime",
			"react-dom/client": "https://esm.sh/react-dom@18.3.1/client",
			"framer-motion": "https://esm.sh/framer-motion@12.42.2?external=react,react-dom",
			"three": "https://esm.sh/three@0.187.0",
			"lenis": "https://esm.sh/lenis@1.3.27"
		}
	}
	</script>
</head>
<body>
	<a class="skip-link" href="#main">Skip to content</a>
	<div id="root"></div>
	<script id="studio-spec" type="application/json">${safeSpec}</script>
	<script type="module">
		import React, { useEffect, useRef } from 'react';
		import { createRoot } from 'react-dom/client';
		import { motion, useReducedMotion } from 'framer-motion';
		import * as THREE from 'three';
		import Lenis from 'lenis';

		const h = React.createElement;
		const spec = JSON.parse(document.getElementById('studio-spec').textContent || '{}');

		function addBox(parent, material, position, size) {
			const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
			mesh.position.set(position[0], position[1], position[2]);
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			parent.add(mesh);
			return mesh;
		}

		function addTree(parent, x, z, scale, materials) {
			const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.055 * scale, .09 * scale, 1.5 * scale, 9), materials.bark);
			trunk.position.set(x, .57 * scale, z);
			trunk.castShadow = true;
			parent.add(trunk);
			[[0, 1.35, 0, .66], [-.3, 1.2, .14, .43], [.3, 1.42, -.1, .48], [.08, 1.68, .06, .4]].forEach(function (part, index) {
				const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(part[3] * scale, 2), index % 2 ? materials.leafDark : materials.leaf);
				canopy.position.set(x + part[0] * scale, part[1] * scale, z + part[2] * scale);
				canopy.scale.set(1, .82, .94);
				canopy.castShadow = true;
				parent.add(canopy);
			});
		}

		function mountScene(canvas, reducedMotion) {
			if (!canvas) return function () {};
			let renderer;
			try {
				renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
			} catch (error) {
				console.warn('The architectural scene is unavailable; showing its static fallback.', error);
				canvas.dataset.failed = 'true';
				return function () {};
			}

			const scene = new THREE.Scene();
			const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
			camera.position.set(9, 7, 13);
			camera.lookAt(0, .6, 0);
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
			renderer.setClearColor(0x000000, 0);
			renderer.outputColorSpace = THREE.SRGBColorSpace;
			renderer.toneMapping = THREE.ACESFilmicToneMapping;
			renderer.toneMappingExposure = 1.2;
			renderer.shadowMap.enabled = true;
			renderer.shadowMap.type = THREE.PCFSoftShadowMap;

			scene.add(new THREE.HemisphereLight(0xf5ebd7, 0x62685f, 2.1));
			const sun = new THREE.DirectionalLight(0xffe6c6, 3.2);
			sun.position.set(-5, 10, 7);
			sun.castShadow = true;
			sun.shadow.mapSize.set(1024, 1024);
			sun.shadow.camera.left = -10;
			sun.shadow.camera.right = 10;
			sun.shadow.camera.top = 10;
			sun.shadow.camera.bottom = -10;
			scene.add(sun);
			const inside = new THREE.PointLight(0xffc991, 28, 8, 2);
			inside.position.set(.9, 1.2, 1.1);
			scene.add(inside);

			const mats = {
				stone: new THREE.MeshStandardMaterial({ color: '#b8b2a5', roughness: .88 }),
				lightStone: new THREE.MeshStandardMaterial({ color: '#e3ded2', roughness: .82 }),
				wood: new THREE.MeshStandardMaterial({ color: '#806b54', roughness: .76 }),
				glass: new THREE.MeshPhysicalMaterial({ color: '#b7c3bb', roughness: .18, metalness: .12, transparent: true, opacity: .48, side: THREE.DoubleSide }),
				dark: new THREE.MeshStandardMaterial({ color: '#3b4840', roughness: .58 }),
				bark: new THREE.MeshStandardMaterial({ color: '#695642', roughness: .95 }),
				leaf: new THREE.MeshStandardMaterial({ color: '#7b8976', roughness: .96 }),
				leafDark: new THREE.MeshStandardMaterial({ color: '#536452', roughness: .98 }),
				ground: new THREE.MeshStandardMaterial({ color: '#c4c0b4', roughness: .98 }),
			};
			const architecture = new THREE.Group();
			scene.add(architecture);
			addBox(architecture, mats.ground, [0, -.27, 0], [8.8, .26, 6.7]);
			addBox(architecture, mats.stone, [-2.05, 1.12, -.18], [3.7, 2.55, 4.85]);
			addBox(architecture, mats.lightStone, [-2.05, 2.46, -.18], [4.1, .16, 5.2]);
			addBox(architecture, mats.dark, [-2.05, 1.2, 2.27], [2.78, 1.95, .08]);
			addBox(architecture, mats.wood, [-2.05, 1.2, 2.33], [2.34, 1.57, .035]);
			addBox(architecture, mats.lightStone, [1.32, 1.18, -.12], [3.72, .12, 4.95]);
			addBox(architecture, mats.glass, [1.32, 1.26, 2.33], [3.7, 2.18, .07]);
			addBox(architecture, mats.lightStone, [1.32, 2.44, 2.3], [4.1, .18, 5.25]);
			addBox(architecture, mats.stone, [3.15, 1.2, -.12], [.16, 2.4, 4.95]);
			for (let index = 0; index < 9; index += 1) {
				const x = -.1 + index * .34;
				addBox(architecture, mats.wood, [x, 1.28, 2.39], [.065, 2.03, .15]);
			}
			for (let index = 0; index < 4; index += 1) {
				addBox(architecture, mats.lightStone, [.13 + index * .78, .35, 2.58], [.025, 1.68, .06]);
			}
			addBox(architecture, mats.dark, [1.08, .55, 2.46], [1.25, .055, .05]);
			addBox(architecture, mats.wood, [-.1, .04, 3.45], [3.9, .12, 1.55]);
			for (let index = 0; index < 4; index += 1) {
				addBox(architecture, mats.stone, [-1.25 + index * .76, -.05, 4.08 + index * .08], [3.4 - index * .35, .1, .45]);
			}
			addBox(architecture, mats.dark, [.75, .83, .96], [1.02, .04, 1.25]);
			[[-3.9, -1.7, .72], [3.8, -1.5, .76], [4.05, 2.6, .58], [-4.25, 2.3, .56]].forEach(function (tree) {
				addTree(architecture, tree[0], tree[1], tree[2], mats);
			});
			const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mats.ground);
			ground.rotation.x = -Math.PI / 2;
			ground.position.y = -.43;
			ground.receiveShadow = true;
			scene.add(ground);

			const host = canvas.parentElement;
			const resize = function () {
				if (!host) return;
				const bounds = host.getBoundingClientRect();
				const width = Math.max(1, bounds.width);
				const height = Math.max(1, bounds.height);
				renderer.setSize(width, height, false);
				camera.aspect = width / height;
				camera.updateProjectionMatrix();
			};
			const observer = host ? new ResizeObserver(resize) : null;
			if (host && observer) observer.observe(host);
			resize();

			let pointerX = 0;
			const onPointerMove = function (event) {
				pointerX = (event.clientX / Math.max(1, window.innerWidth) - .5) * 2;
			};
			if (!reducedMotion) window.addEventListener('pointermove', onPointerMove, { passive: true });
			const lenis = new Lenis({ autoRaf: false, smoothWheel: !reducedMotion, syncTouch: false, duration: 1.05 });
			let frameId = 0;
			const animate = function (time) {
				if (!reducedMotion) {
					lenis.raf(time);
					const scroll = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
					architecture.rotation.y += ((pointerX * .045 + scroll * .14) - architecture.rotation.y) * .035;
					architecture.position.y = Math.sin(time * .00035) * .025;
				}
				renderer.render(scene, camera);
				frameId = window.requestAnimationFrame(animate);
			};
			frameId = window.requestAnimationFrame(animate);

			return function cleanup() {
				window.cancelAnimationFrame(frameId);
				window.removeEventListener('pointermove', onPointerMove);
				if (observer) observer.disconnect();
				lenis.destroy();
				architecture.traverse(function (object) {
					if (object instanceof THREE.Mesh) {
						object.geometry.dispose();
						if (Array.isArray(object.material)) object.material.forEach(function (material) { material.dispose(); });
						else object.material.dispose();
					}
				});
				Object.values(mats).forEach(function (material) { material.dispose(); });
				renderer.dispose();
			};
		}

		function App() {
			const canvasRef = useRef(null);
			const reducedMotion = useReducedMotion() === true;
			useEffect(function () { return mountScene(canvasRef.current, reducedMotion); }, [reducedMotion]);
			const reveal = reducedMotion ? { initial: false } : {
				initial: { opacity: 0, y: 22 },
				whileInView: { opacity: 1, y: 0 },
				viewport: { once: true, amount: .22 },
				transition: { duration: .72, ease: [.22, 1, .36, 1] },
			};
			const projectCards = spec.projects.map(function (project, index) {
				return h(motion.article, { className: 'project-card', key: project.name, ...reveal },
					h('div', { className: 'project-card__art project-card__art--' + index, 'aria-hidden': 'true' },
						h('span', { className: 'project-card__art-label' }, 'Selected work · 0' + (index + 1))),
					h('div', { className: 'project-card__info' },
						h('h3', null, project.name),
						h('span', { className: 'project-card__year' }, project.year),
						h('p', null, project.location + ' — ' + project.summary)));
			});

			return h(React.Fragment, null,
				h('header', { className: 'topbar shell' },
					h('div', { className: 'topbar__inner' },
						h('a', { className: 'wordmark', href: '#top', 'aria-label': spec.brand + ' home' },
							h('span', { className: 'wordmark__seal', 'aria-hidden': 'true' }, 'M'),
							h('span', null, spec.brand)),
						h('nav', { className: 'nav', 'aria-label': 'Main navigation' },
							h('a', { href: '#work' }, 'Work'),
							h('a', { className: 'nav__link--optional', href: '#studio' }, 'Studio'),
							h('a', { className: 'nav__contact', href: '#contact' }, 'Contact')))),
				h('main', { id: 'main' },
					h('section', { className: 'hero shell', id: 'top', 'aria-labelledby': 'hero-title' },
						h(motion.div, { className: 'hero__copy', ...reveal },
							h('p', { className: 'eyebrow' }, 'Independent architecture · ' + spec.location),
							h('h1', { id: 'hero-title' },
								spec.headline[0] + ' ',
								h('span', null, spec.headline[1])),
							h('p', { className: 'hero__intro' }, spec.intro),
							h('div', { className: 'hero__actions' },
								h('a', { className: 'button', href: '#work' }, spec.primaryCta, h('span', { className: 'button__arrow', 'aria-hidden': 'true' }, '↗')),
								h('a', { className: 'text-link', href: '#contact' }, spec.secondaryCta)),
							h('div', { className: 'hero__meta' },
								h('div', null, h('strong', null, 'Practice'), 'Architecture & interiors'),
								h('div', null, h('strong', null, 'Based in'), spec.location))),
						h('div', { className: 'hero__visual' },
							h('div', { className: 'scene-fallback', 'aria-hidden': 'true' }),
							h('canvas', { className: 'hero__canvas', ref: canvasRef, role: 'img', 'aria-label': 'A softly lit three-dimensional study of a modern courtyard house' }),
							h('span', { className: 'scene-label scene-label--top' }, 'Material study · stone / oak / glass'),
							h('span', { className: 'scene-index', 'aria-hidden': 'true' }, '01 / 03'),
							h('span', { className: 'scroll-note', 'aria-hidden': 'true' }, h('span', { className: 'scroll-note__line' }), 'Scroll to explore'),
							h('span', { className: 'scene-label scene-label--bottom' }, '55° 40′ N · 12° 34′ E'))),
					h(motion.section, { className: 'intro shell', ...reveal, 'aria-labelledby': 'intro-title' },
						h('div', { className: 'intro__side' },
							h('p', null, '01 / A considered approach'),
							h('p', null, 'Space · Light · Matter')),
						h('div', { className: 'intro__main' },
							h('h2', { id: 'intro-title' }, 'Good spaces do not ask for attention. ', h('em', null, 'They give it back.')),
							h('div', { className: 'intro__bottom' },
								h('p', null, 'We work from the qualities already present — the grain of a place, the path of the sun, the rituals of the people who will live there.'),
								h('a', { className: 'text-link', href: '#studio' }, 'How we work')))),
					h('section', { className: 'work shell', id: 'work', 'aria-labelledby': 'work-title' },
						h(motion.div, { className: 'section-heading', ...reveal },
							h('h2', { id: 'work-title' }, 'Selected work'),
							h('p', { className: 'section-heading__count' }, 'A small collection · 2024—2026')),
						h('div', { className: 'project-grid' }, projectCards)),
					h(motion.section, { className: 'studio', id: 'studio', ...reveal, 'aria-labelledby': 'studio-title' },
						h('div', { className: 'studio__visual', role: 'img', 'aria-label': 'A geometric study of light moving through an architectural opening' }),
						h('div', { className: 'studio__copy' },
							h('p', { className: 'eyebrow' }, '02 / The studio'),
							h('h2', { id: 'studio-title' }, 'Less, but with ', h('em', null, 'intention.')),
							h('p', null, 'A close-knit practice for people who value clarity over spectacle. From first sketch to final detail, the same small team stays with the work.'),
							h('a', { className: 'text-link studio__link', href: '#contact' }, 'Meet the practice'))),
					h(motion.section, { className: 'contact shell', id: 'contact', ...reveal, 'aria-labelledby': 'contact-title' },
						h('div', null,
							h('p', { className: 'eyebrow' }, '03 / Start a conversation'),
							h('h2', { id: 'contact-title' }, 'Make room for ', h('em', null, 'what matters.'))),
						h('div', { className: 'contact__action' },
							h('a', { className: 'button', href: 'mailto:' + spec.contactEmail }, 'Tell us about your project', h('span', { className: 'button__arrow', 'aria-hidden': 'true' }, '↗'))))),
				h('footer', { className: 'footer' },
					h('div', { className: 'footer__inner shell' },
						h('a', { className: 'wordmark', href: '#top' }, h('span', { className: 'wordmark__seal', 'aria-hidden': 'true' }, 'M'), h('span', null, spec.brand)),
						h('span', null, 'Independent practice · ' + spec.location),
						h('div', { className: 'footer__links' },
							h('a', { href: '#work' }, 'Work'),
							h('a', { href: '#contact' }, 'Contact'),
							h('span', null, '© 2026')))));
		}

		createRoot(document.getElementById('root')).render(h(App));
	</script>
</body>
</html>`;
}
