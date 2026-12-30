# Contact form function

The site is static on GitHub Pages. This Azure Function receives the homepage's
"Send inquiry" form and emails it through Microsoft 365. It sends from
jrlaubenstein@totalcms.com to that same mailbox, with Reply-To set to the visitor, so
replying in Outlook goes straight to them.

It signs in to Microsoft 365 with the Function App's **managed identity**, so there's no
password or client secret to store, leak or renew.

The form posts to `https://<function app domain>/api/contact`. Until `data-endpoint` in
`../index.html` is set to that address, the form falls back to opening the visitor's own
email app.

## One-time setup

All of this is done by someone with admin access to John's Microsoft 365 and Azure.

### 1. Create the Function App (portal.azure.com)

Sign in with the Microsoft 365 admin account, so Azure uses the same organization
(tenant) as the mailbox. If there's no Azure subscription yet, create one (pay-as-you-go).
A contact form this small should stay within the Functions free monthly allowance.

1. **Create a resource**, then **Function App**, then the **Flex Consumption** plan.
2. Runtime stack **Node.js**, version **22**. Region: one near Illinois, such as Central US.
3. Accept the defaults for storage and monitoring (Application Insights on), and create it.

### 2. Turn on its managed identity

1. In the Function App, open **Settings**, then **Identity**. Under **System assigned**,
   set Status to **On** and save.
2. Note the **Object (principal) ID** shown there.
3. In entra.microsoft.com, open **Enterprise applications**, set the filter
   *Application type* to **Managed Identities**, and open the one named after the Function
   App. Note its **Application ID**.

**Don't** grant the identity the Microsoft Graph Mail.Send permission in Entra. Granted
there, it can send as *every* mailbox in the organization. Step 3 grants it for John's
mailbox only.

### 3. Allow it to send as one mailbox only (Exchange Online PowerShell)

This uses Exchange Online's RBAC for Applications. See Microsoft's page "Role Based Access
Control for Applications in Exchange Online".

```powershell
Connect-ExchangeOnline

New-ServicePrincipal -AppId <Application ID> -ObjectId <Object (principal) ID> `
  -DisplayName "totalcms.com contact form"

New-ManagementScope -Name "CMS contact form mailbox" `
  -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'jrlaubenstein@totalcms.com'"

New-ManagementRoleAssignment -App <Application ID> -Role "Application Mail.Send" `
  -CustomResourceScope "CMS contact form mailbox"

# Check: InScope should be True for John's mailbox ...
Test-ServicePrincipalAuthorization -Identity <Application ID> -Resource jrlaubenstein@totalcms.com | Format-Table
# ... and False for any other mailbox in the organization.
Test-ServicePrincipalAuthorization -Identity <Application ID> -Resource <another mailbox> | Format-Table
```

Permission changes can take 30 minutes to 2 hours to reach Microsoft Graph.

### 4. Deploy the code (from this folder)

Needs the Azure CLI (`az`) and Azure Functions Core Tools (`func`), version 4.

```bash
az login
npm install
func azure functionapp publish <function app name>
```

The publish output lists the function's address, ending in `/api/contact`. It's also on
the Function App's **Overview** page as the default domain. Put the full address in
`data-endpoint` on the form in `../index.html`, then push.

Optional app settings (**Settings**, then **Environment variables**). Both have defaults
in the code:

- `MAILBOX`: the address inquiries are delivered to. Default `jrlaubenstein@totalcms.com`.
- `SENDER`: the account they're sent as, given as its object ID or sign-in name (UPN).
  Microsoft Graph won't look an account up by an email alias, so if the mailbox's email
  address differs from its sign-in name, use the account's object ID here. If the account
  changes, change the management scope in step 3 too.

The live setup is the Function App `cms-contact-708171` in resource group
`cms-contact-rg` (Central US), at `https://cms-contact-708171.azurewebsites.net/api/contact`.
- `ALLOWED_ORIGINS`: the sites allowed to post the form. Default
  `https://totalcms.com,https://www.totalcms.com`.

Leave the Function App's own **CORS** setting empty. The function answers CORS itself.

### 5. Test

Send an inquiry from https://totalcms.com and confirm it arrives in John's inbox. Failures
appear in the Function App's **Log stream** and in Application Insights as "send failed"
with Microsoft's error. The visitor sees "Your inquiry didn't send. Try again, or call
630.428.2412."

## Developing

`npm test` runs the tests. `func start` runs it locally at
`http://localhost:7071/api/contact`. A valid inquiry can't send locally because there's no
managed identity, so it returns `send_failed`; everything up to that point works the same
as in Azure. `func start` needs a `local.settings.json`, which isn't committed:

```json
{ "IsEncrypted": false, "Values": { "FUNCTIONS_WORKER_RUNTIME": "node", "AzureWebJobsStorage": "" } }
```

## What the function checks

- Only accepts posts from the allowed sites.
- First name, last name, a valid email and a message are required, and each field has a
  length limit.
- A hidden "Company website" field catches bots. When it's filled in, the function reports
  success and sends nothing.
