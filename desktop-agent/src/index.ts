import { agentConfig } from './config';
import { startDesktopAgent } from './services/agentClient';

console.log('=====================================================');
console.log('  JARVIS Local Windows Desktop Automation Agent');
console.log(`  Host: ${agentConfig.hostname} (${agentConfig.platform})`);
console.log(`  Approved Project Dir: ${agentConfig.approvedProjectDir}`);
console.log(`  Backend Hub: ${agentConfig.backendUrl}`);
console.log('=====================================================');

startDesktopAgent();
