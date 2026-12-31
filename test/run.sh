#!/bin/zsh
# Types, rules and tests, side by side, with this Mac's own copy of Claude Code. Plays nothing, spends nothing.
#   test/run.sh <an empty scratch folder> [lines of test output]     TSC=<path to tsc>
R=${0:A:h:h}; W=${1:?a scratch folder}; C=${CLAUDE_CODE_EXECPATH:-claude}; D=$(ls -td /private/tmp/claude-*/bundled-skills/*/*/plugin-authoring(N) | head -1)
mkdir -p $W/test; cp -R $R/plugins/catch/. $W/; cp $R/test/*.tsx $W/test/; cp $D/types/claude-code.d.ts $W/api.d.ts
echo '{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true, "target": "es2023", "module": "esnext", "moduleResolution": "bundler", "lib": ["es2023"], "types": [], "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment", "noEmit": true, "skipLibCheck": true }, "include": ["api.d.ts", "types", "hooks"] }' > $W/tsconfig.json
(${TSC:-tsc} -p $W > $W/tsc.txt 2>&1; echo "types: exit $?" >> $W/tsc.txt) &
("$C" plugin validate $R > $W/validate.txt 2>&1; "$C" plugin validate $R/plugins/catch >> $W/validate.txt 2>&1) &
("$C" plugin test $W > $W/test.txt 2>&1; echo "tests: exit $?" >> $W/test.txt) &
wait
grep -v "^$" $W/tsc.txt | tail -14; grep -iE "✘|⚠|error|warn|passed|failed" $W/validate.txt; grep -v TREE $W/test.txt | tail -${2:-70}
