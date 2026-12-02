import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/');});
test('starts without sample source or an executable image',async({page})=>{
    await expect(page.getByRole('textbox',{name:'Assembly source'})).toHaveValue('');
    await expect(page.getByRole('button',{name:'Example',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'▶ Run',exact:true})).toBeDisabled();
    await expect(page.getByRole('button',{name:'Step',exact:true})).toBeDisabled();
    await expect(page.getByRole('button',{name:'Reset',exact:true})).toBeDisabled();
    await expect(page.getByTestId('FGCR')).toHaveText('x0000');
});
test('legacy source storage is not restored into the student editor',async({page})=>{
    await page.evaluate(()=>localStorage.setItem('keypad-source','legacy instructor source'));
    await page.reload();
    await expect(page.getByRole('textbox',{name:'Assembly source'})).toHaveValue('');
});
test('assembly errors preserve loaded program; stepping and breakpoints work',async({page})=>{
    const source=page.getByRole('textbox',{name:'Assembly source'});
    await source.fill('.ORIG x3000\nADD R0,R0,#16\n.END');
    await page.getByRole('button',{name:'Assemble & load'}).click();
    await expect(page.getByRole('status')).toContainText('range');
    await source.fill('.ORIG x3000\nADD R0,R0,#1\nHALT\n.END');
    await page.getByRole('button',{name:'Assemble & load'}).click();
    await page.getByRole('button',{name:'Step',exact:true}).click();
    await expect(page.getByRole('button',{name:/R0 x0001/})).toBeVisible();
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.getByRole('button',{name:'Breakpoint line 3',exact:true}).click();
    await page.getByRole('button',{name:'▶ Run',exact:true}).click();
    await expect(page.getByRole('button',{name:'PC x3001'})).toBeVisible();
    await expect(page.getByRole('button',{name:'▶ Run',exact:true})).toBeVisible();
});
test('console traps accept input and emit output',async({page})=>{
    await page.getByRole('textbox',{name:'Assembly source'}).fill('.ORIG x3000\nGETC\nOUT\nHALT\n.END');
    await page.getByRole('button',{name:'Assemble & load'}).click();
    await page.getByRole('button',{name:'▶ Run',exact:true}).click();
    await page.getByRole('tab',{name:/console/i}).click();
    await expect(page.getByLabel('Console output')).toContainText('Waiting');
    await page.getByRole('textbox',{name:'Terminal input'}).fill('Z');
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await expect(page.getByLabel('Console output')).toContainText('Z');
});
test('source upload is editable and layout stays within viewport',async({page})=>{
    await page.locator('input[type=file]').setInputFiles({name:'custom.asm',mimeType:'text/plain',buffer:Buffer.from('.ORIG x3000\nHALT\n.END')});
    await expect(page.getByRole('textbox',{name:'Assembly source'})).toHaveValue('.ORIG x3000\nHALT\n.END');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('backgrounding pauses execution and clears held input',async({page,context})=>{
    await page.getByRole('textbox',{name:'Assembly source'}).fill('.ORIG x3000\nWAIT BR WAIT\n.END');
    await page.getByRole('button',{name:'Assemble & load'}).click();
    await page.getByRole('button',{name:'▶ Run',exact:true}).click();
    await page.getByRole('button',{name:/^Key 6,/}).dispatchEvent('pointerdown',{pointerId:1});
    const other=await context.newPage();await other.goto('about:blank');await other.bringToFront();
    await page.bringToFront();
    await expect(page.getByRole('button',{name:'▶ Run',exact:true})).toBeVisible();
    await expect(page.getByTestId('KPDR')).toHaveText('x0000');await other.close();
});
