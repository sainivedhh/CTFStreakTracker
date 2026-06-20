const assert = require('assert');
const svgGenerator = require('../lib/svg-generator');

console.log('🧪 Running CTF Streak Tracker Streak Tests...\n');

// Mock Config
const mockConfig = {
  timezone: 'Asia/Kolkata',
  targetDailyMinutes: 30
};

// Test Case 1: Empty history
console.log('Test 1: Empty history yields 0 streaks');
const stats1 = svgGenerator.calculateStats([], mockConfig);
assert.strictEqual(stats1.currentStreak, 0);
assert.strictEqual(stats1.longestStreak, 0);
assert.strictEqual(stats1.totalHours, 0.0);
console.log('✔ Test 1 Passed\n');

// Test Case 2: Continuous streak (today + past 2 days)
console.log('Test 2: Continuous streak calculation');
const now = new Date();
const today = now.toISOString();

const yesterday = new Date();
yesterday.setDate(now.getDate() - 1);

const dayBefore = new Date();
dayBefore.setDate(now.getDate() - 2);

const mockHistory2 = [
  { platform: 'HTB', startTime: today, durationMinutes: 60 },
  { platform: 'THM', startTime: yesterday.toISOString(), durationMinutes: 45 },
  { platform: 'HTB', startTime: dayBefore.toISOString(), durationMinutes: 90 }
];

const stats2 = svgGenerator.calculateStats(mockHistory2, mockConfig);
assert.strictEqual(stats2.currentStreak, 3);
assert.strictEqual(stats2.longestStreak, 3);
assert.strictEqual(stats2.totalHours, 3.3); // 195 mins total = 3.25 -> 3.3 hrs
console.log('✔ Test 2 Passed\n');

// Test Case 3: Broken streak with active yesterday (still counts as active streak)
console.log('Test 3: Streak with active yesterday but inactive today');
// In this case, today has 0 activity, but yesterday was active, so the streak is still alive
const mockHistory3 = [
  { platform: 'HTB', startTime: yesterday.toISOString(), durationMinutes: 30 },
  { platform: 'THM', startTime: dayBefore.toISOString(), durationMinutes: 30 }
];

const stats3 = svgGenerator.calculateStats(mockHistory3, mockConfig);
assert.strictEqual(stats3.currentStreak, 2);
assert.strictEqual(stats3.longestStreak, 2);
console.log('✔ Test 3 Passed\n');

// Test Case 4: Historical longer streak vs current shorter streak
console.log('Test 4: Historical longer streak vs current shorter streak');
const day3 = new Date(); day3.setDate(now.getDate() - 3); // inactive (break)
const day4 = new Date(); day4.setDate(now.getDate() - 4); // active
const day5 = new Date(); day5.setDate(now.getDate() - 5); // active
const day6 = new Date(); day6.setDate(now.getDate() - 6); // active
const day7 = new Date(); day7.setDate(now.getDate() - 7); // active

const mockHistory4 = [
  // Current streak: today (1 day) - yesterday is inactive, so current streak is 1
  { platform: 'HTB', startTime: today, durationMinutes: 30 },
  // Historical streak: day 4 to 7 (4 days)
  { platform: 'HTB', startTime: day4.toISOString(), durationMinutes: 30 },
  { platform: 'THM', startTime: day5.toISOString(), durationMinutes: 45 },
  { platform: 'HTB', startTime: day6.toISOString(), durationMinutes: 30 },
  { platform: 'HTB', startTime: day7.toISOString(), durationMinutes: 60 }
];

const stats4 = svgGenerator.calculateStats(mockHistory4, mockConfig);
assert.strictEqual(stats4.currentStreak, 1);
assert.strictEqual(stats4.longestStreak, 4);
console.log('✔ Test 4 Passed\n');

console.log('🎉 All tests completed successfully!');
