import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',timeout:120000,workers:1,
  use:{baseURL:'http://127.0.0.1:8081',headless:true,channel:'msedge',viewport:{width:1440,height:1050},screenshot:'only-on-failure',trace:'retain-on-failure'},
  reporter:'list',
});
