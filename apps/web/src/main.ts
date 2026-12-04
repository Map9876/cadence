import { mount } from 'svelte';
import App from './App.svelte';
import './styles/tokens.css';
import { ensureCanonical } from './lib/seo';

ensureCanonical();

const target = document.getElementById('app');
if (!target) throw new Error('#app not found');

export default mount(App, { target });
