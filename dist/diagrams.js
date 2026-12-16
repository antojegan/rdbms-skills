const lessonDiagrams = [
  ['From purchase to report', [['Data','Notebook · ₹50 · 2 units'],['Bill calculation','2 × ₹50 = ₹100'],['Saved sale','Order 5001 · ₹100'],['Daily sales report','Add the totals of completed bills']], 'The same ₹100 answers the cashier’s question now and becomes input for a later report.'],
  ['How a customer’s order connects to products', [['CUSTOMER','Customer 27'],['0 or more orders','SALES_ORDER · Order 5001'],['One or more lines on a completed bill','ORDER_ITEM · Line 1'],['Exactly one product per line','PRODUCT · Notebook']], 'Read downward from customer to product. A product can appear on many order lines, and each order line belongs to exactly one order.'],
  ['How a foreign key finds its parent', [['CATEGORY','category_id = 1 · Stationery (primary key)'],['PRODUCT','product_id = 101 · Notebook'],['Matching reference','PRODUCT.category_id = 1 (foreign key)']], 'Many product rows can reference category 1. A product cannot reference category 99 unless that category exists.'],
  ['Selection and projection', [['PRODUCT rows','Notebook · 4 in stock / Pen · 20 in stock'],['Selection: stock_qty < 10','Notebook · 4 in stock'],['Projection: product_name','Notebook']], 'Selection keeps qualifying rows. Projection keeps the requested columns.'],
  ['Split repeated invoice facts', [['Before','Invoice lines repeat sale date, customer phone and product name'],['Order-level facts','SALES_ORDER · sale date and customer ID'],['Customer and product facts','CUSTOMER · phone / PRODUCT · name'],['Line-level facts','ORDER_ITEM · product ID, quantity and price at sale']], 'The last three boxes are destinations after the split. Changing a customer phone requires one customer-row update.'],
  ['The two outcomes of a sale transaction', [['Begin sale','Add the bill and adjust stock'],['If all required steps succeed','COMMIT · save the bill and stock change'],['If a required step fails','ROLLBACK · undo the uncommitted bill and stock change']], 'The bottom two boxes are alternative outcomes. Rolling back prevents a partially recorded sale.'],
  ['Create the parent before the child', [['1. Create CATEGORY','Define category_id as its primary key'],['2. Create PRODUCT','Reference CATEGORY(category_id)'],['3. Inspect the definition','Use DESC product and USER_CONSTRAINTS']], 'Oracle needs the referenced key to exist when it creates the foreign key.'],
  ['Roll back to a savepoint', [['INSERT','Add Notebook at ₹50'],['SAVEPOINT before_price','Remember this point in the transaction'],['UPDATE','Temporarily change the price to ₹55'],['ROLLBACK TO before_price','Undo the update only'],['COMMIT','Keep the inserted Notebook at ₹50']], 'A rollback to a savepoint preserves earlier work in the same transaction.'],
  ['How a grouped report takes shape', [['FROM product','Read the product rows'],['WHERE stock_qty > 0','Keep in-stock products'],['GROUP BY category_id','Place products into category groups'],['HAVING COUNT(*) >= 2','Keep groups containing at least two products'],['SELECT and ORDER BY','Show the count and average price for each group, sorted by count']], 'This is a logical walkthrough of the example. WHERE checks individual rows, and HAVING checks groups.'],
  ['What a left join preserves', [['Left table: CATEGORY','1 · Stationery / 2 · Grocery'],['Right table: PRODUCT','101 · Notebook belongs to category 1'],['Joined rows','Stationery · Notebook / Grocery · NULL'],['COUNT(product_id) by category','Stationery · 1 / Grocery · 0']], 'Grocery stays in the result even without a matching product. COUNT(product_id) skips its null product ID.'],
  ['Follow a PL/SQL block', [['DECLARE','Set price to ₹50 and quantity to 2'],['BEGIN','Calculate total = ₹100'],['IF total >= 100','Print Total: 100'],['END and slash','End the block. A slash submits it in SQL*Plus.']], 'With quantity 1, the total would be ₹50 and the ELSE branch would print Below 100.'],
  ['Trace an explicit cursor', [['OPEN','Start the low-stock query'],['FETCH','Try to read the next row'],['If a row is available','Print that product and fetch again'],['If %NOTFOUND is true','Exit the loop and CLOSE the cursor']], 'Check %NOTFOUND immediately after FETCH so an unsuccessful fetch never reaches the print statement.'],
  ['What happens when a stock check fails', [['Inputs','Requested 12 · available 10'],['Evaluate the rule','12 is greater than 10'],['Raise an application error','ORA-20001 · Insufficient stock'],['Caller handles failure','Report the problem and roll back any earlier sale steps']], 'Raising an error signals failure to the caller. The caller controls the rest of the transaction.'],
  ['Follow a function call', [['Input','fn_order_total(5001)'],['Read matching order lines','2 notebooks at ₹50 / 3 pens at ₹10'],['Calculate the total','₹100 + ₹30'],['RETURN','₹130']], 'The function receives an order ID and returns one value for use in a report or PL/SQL block.'],
  ['Stock check inside the inventory trigger', [['Insert an order line','Request 4 pens with 10 in stock'],['BEFORE INSERT trigger','Check for positive quantity and update stock only if sufficient'],['If the stock row updates','Stock becomes 6. The order line can be inserted.'],['If no stock row updates','Raise an error. The insert fails.']], 'The bottom two boxes are alternative outcomes. A successful stock update is committed with the order line.']
];

function renderLessonDiagram(week) {
  const [title, steps, caption] = lessonDiagrams[week - 1];
  const cards = steps.map(([heading, content]) =>
    '<li><strong>' + escapeHtml(heading) + '</strong><span>' + escapeHtml(content) + '</span></li>'
  ).join('');
  const branched = [6, 12, 15].includes(week);
  return '<figure class="panel lesson-visual' + (branched ? ' branched' : '') +
    '" id="diagram"><h2>' + escapeHtml(title) + '</h2><p class="diagram-reading"><strong>How to read it.</strong> ' +
    (branched ? 'Follow the first steps, then compare the two possible outcomes at the end.' :
      week === 2 ? 'Start at CUSTOMER and follow the connections. Read each label before moving to the next entity.' :
      week === 5 ? 'Start with the repeated invoice facts. The next three boxes show where those facts belong.' :
      'Start with the first box. At each connection, compare what you started with and what the next box shows.') +
    '</p><ol>' + cards +
    '</ol><figcaption>' + escapeHtml(caption) + '</figcaption></figure>';
}

const erConceptVisuals = {
  'Entities and attributes': `
    <figure class="concept">
      <h3>One product and the facts that describe it</h3>
      <div class="er-tree"><strong class="er-node">PRODUCT</strong></div>
      <div class="er-children">
        <div class="er-node"><strong>product_id</strong><span>101 · key</span></div>
        <div class="er-node"><strong>product_name</strong><span>Notebook · simple</span></div>
        <div class="er-node"><strong>unit_price</strong><span>₹50 · simple</span></div>
      </div>
      <figcaption>PRODUCT is the entity type. Notebook 101 is one instance. Its attributes record facts about that instance. An ORDER_ITEM is a weak entity in this design because line 1 needs its order ID to tell it apart from line 1 on another bill.</figcaption>
      <ol class="concept-reading">
        <li>Start at the top box. It names the kind of record we keep.</li>
        <li>Follow the branches. Each smaller box names one field and shows an example value.</li>
        <li>Look for the key. Product ID 101 identifies this notebook even if another product uses the same name.</li>
      </ol>
      <dl class="er-examples">
        <dt>Composite</dt><dd>A customer address can be split into street, city and PIN code.</dd>
        <dt>Multivalued</dt><dd>A customer can have a mobile number and a work number.</dd>
        <dt>Derived</dt><dd>A line total can be calculated from 2 notebooks × ₹50 = ₹100.</dd>
      </dl>
    </figure>`,
  'Cardinality and participation': `
    <figure class="concept">
      <h3>Read an ER relationship from both sides</h3>
      <div class="er-relation">
        <div class="er-node"><strong>CUSTOMER</strong><span>0 to many orders</span></div>
        <span class="er-link">places</span>
        <div class="er-node"><strong>SALES_ORDER</strong><span>Exactly 1 customer in this example</span></div>
      </div>
      <figcaption>The maximum tells you the cardinality. Here one customer can have many orders. The minimum tells you the participation. Zero makes orders optional for a customer, while a minimum of one makes the customer mandatory for an order in this example.</figcaption>
      <ol class="concept-reading">
        <li>Pick one customer and look toward orders. A customer may have none, one, or several.</li>
        <li>Now pick one order and look back toward customers. That order has exactly one customer.</li>
      </ol>
      <table class="er-table">
        <thead><tr><th scope="col">Relationship</th><th scope="col">Retail example</th></tr></thead>
        <tbody>
          <tr><th scope="row">1 to 1</th><td>A completed bill has one receipt in this design. Each receipt belongs to one bill.</td></tr>
          <tr><th scope="row">1 to many</th><td>Customer 27 has orders 5001 and 5002. Customer 28 has no orders yet.</td></tr>
          <tr><th scope="row">Many to many</th><td>Two suppliers can supply notebooks. Each supplier can supply several products.</td></tr>
        </tbody>
      </table>
      <p>Degree counts the entity types involved. An employee supervising another employee is unary. A customer placing an order is binary. A supplier offering a product to a branch is ternary when the offer depends on all three together.</p>
    </figure>`,
  'Specialization and higher-level relationships': `
    <figure class="concept">
      <h3>Specialization and generalization</h3>
      <div class="er-tree"><div class="er-node"><strong>PERSON</strong><span>Shared fields · person ID and name</span></div></div>
      <div class="er-children">
        <div class="er-node"><strong>CUSTOMER</strong><span>Customer field · loyalty points</span></div>
        <div class="er-node"><strong>EMPLOYEE</strong><span>Employee field · job role</span></div>
      </div>
      <figcaption>Read downward for specialization. A person can be modeled as a customer or an employee with extra fields. Read upward for generalization. Both types share a name and an ID, so those fields belong on PERSON.</figcaption>
    </figure>
    <figure class="concept">
      <h3>Aggregation and composition</h3>
      <dl class="er-examples">
        <dt>Aggregation</dt><dd><div class="er-node"><strong>Supplier A supplies Notebook 101</strong><span>This entire agreement is what the manager approves.</span></div>Approval concerns the supplier–product pairing, so we treat that relationship as one unit.</dd>
        <dt>Composition</dt><dd><div class="er-node"><strong>Order 5001 contains line 1</strong><span>Line 1 describes two notebooks on this bill.</span></div>The line is part of this specific order and has no independent identity outside it.</dd>
      </dl>
    </figure>`
};
