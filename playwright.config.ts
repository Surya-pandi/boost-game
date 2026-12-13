import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir:'./e2e', fullyParallel:false, workers:1, timeout:45000, use:{baseURL:'http://localhost:3000',headless:true,trace:'retain-on-failure'}, webServer:{command:'npm run dev',url:'http://localhost:3000',reuseExistingServer:!process.env.CI,timeout:120000}, reporter:'list' });
